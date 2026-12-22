"""Dumps Player - exam practice app (pywebview front end + JSON library)."""
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser

import webview

from version import PUSH_TOPIC, REPO, VERSION

try:
    from cloud_url import CLOUD_URL  # gitignored; baked into the build
except Exception:
    CLOUD_URL = ""  # no backend: the app runs standalone with local exams only

APP_NAME = "Dumps Player"
# Settings/progress live in %APPDATA% (hidden); converted exams live in "Exams" next to the exe.
DATA_DIR = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"), "DumpsPlayer")
STATE_FILE = os.path.join(DATA_DIR, "state.json")
OLD_LIB_DIR = os.path.join(DATA_DIR, "library")
if getattr(sys, "frozen", False):
    APP_DIR = os.path.dirname(os.path.abspath(sys.executable))
else:
    APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB_DIR = os.path.join(APP_DIR, "Exams")
os.makedirs(DATA_DIR, exist_ok=True)
# Downloaded/opened exams are cached here (hidden, internal) — the shared library on the Drive is the
# source of truth, so there is no visible "Exams" folder next to the exe when a backend is configured.
CACHE_DIR = os.path.join(DATA_DIR, "cache")
os.makedirs(CACHE_DIR, exist_ok=True)
CATALOG_FILE = os.path.join(DATA_DIR, "catalog.json")  # the library list as last seen, so the app opens at once
if not CLOUD_URL:  # standalone build: keep a local Exams folder next to the exe
    try:
        os.makedirs(LIB_DIR, exist_ok=True)
        _probe = os.path.join(LIB_DIR, ".write_test")
        open(_probe, "w").close()
        os.remove(_probe)
    except OSError:  # exe placed somewhere read-only (e.g. Program Files)
        LIB_DIR = os.path.join(DATA_DIR, "Exams")
        os.makedirs(LIB_DIR, exist_ok=True)


def _clean_name(title):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", title or "exam").strip(" .") or "exam"
    return name[:80]


def _migrate_old_library():
    """Move exams from the old %APPDATA% library into the Exams folder (one time)."""
    if not os.path.isdir(OLD_LIB_DIR):
        return
    os.makedirs(LIB_DIR, exist_ok=True)  # the Exams folder may not exist in cloud mode
    for fn in os.listdir(OLD_LIB_DIR):
        src = os.path.join(OLD_LIB_DIR, fn)
        if not fn.endswith(".json"):
            continue
        try:
            with open(src, encoding="utf-8") as f:
                title = json.load(f).get("title") or fn[:-5]
        except Exception:
            continue
        dst = os.path.join(LIB_DIR, _clean_name(title) + ".json")
        if not os.path.exists(dst):
            os.replace(src, dst)
    try:
        os.rmdir(OLD_LIB_DIR)
    except OSError:
        pass


_migrate_old_library()

EXE_NAME = "DumpsPlayer.exe"
BACKUP_DIR = os.path.join(DATA_DIR, "backups")


CONFIG_FILE = os.path.join(DATA_DIR, "config.json")


def _load_config():
    try:
        with open(CONFIG_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _save_config(cfg):
    _atomic_write(CONFIG_FILE, json.dumps(cfg, ensure_ascii=False, indent=1))


def _shared_dir():
    d = _load_config().get("shared_dir")
    return d if d and os.path.isdir(d) else None


_VER_SUFFIX = re.compile(r"[\s_-]*v?\d+(?:\.\d+)+[a-z]?$", re.I)


def _family(ex):
    """Identify "the same exam" across versions: vendor + exam code without its version suffix.
    e.g. NSE4_FGT_AD-7.4 and NSE4_FGT_AD-7.6 -> fortinet|nse4_fgt_ad ; H12-811_V2.0 -> huawei|h12-811"""
    meta = ex.get("meta") or {}
    code = (meta.get("code") or ex.get("title") or "").strip()
    base = _VER_SUFFIX.sub("", code) or code
    return f"{(meta.get('vendor') or '').strip().lower()}|{base.lower()}"


def _cleanup_old_exe():
    """Delete the previous version left behind by a self-update."""
    if not getattr(sys, "frozen", False):
        return
    old = os.path.splitext(sys.executable)[0] + ".old.exe"
    for _ in range(60):
        if not os.path.exists(old):
            return
        try:
            os.remove(old)
            return
        except OSError:
            time.sleep(1)  # the old process may still be shutting down (also retried on every start)


def _daily_backup():
    """Keep one copy of the progress file per day (last 14 days)."""
    try:
        if not os.path.exists(STATE_FILE):
            return
        os.makedirs(BACKUP_DIR, exist_ok=True)
        dst = os.path.join(BACKUP_DIR, f"state-{datetime.date.today():%Y-%m-%d}.json")
        if not os.path.exists(dst):
            with open(STATE_FILE, "rb") as a, open(dst, "wb") as b:
                b.write(a.read())
        files = sorted(f for f in os.listdir(BACKUP_DIR) if f.startswith("state-"))
        for f in files[:-14]:
            os.remove(os.path.join(BACKUP_DIR, f))
    except OSError:
        pass


def _ver(v):
    return tuple(int(x) for x in re.findall(r"\d+", v or "0")[:3]) or (0,)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _location(url):
    """Return where github.com redirects url to (without downloading anything)."""
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "DumpsPlayer-Updater"})
    try:
        with opener.open(req, timeout=15) as r:
            return r.geturl(), r.status
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308):
            return e.headers.get("Location", ""), e.code
        raise


def _latest_tag():
    loc, _ = _location(f"https://github.com/{REPO}/releases/latest")
    m = re.search(r"/releases/tag/v?([\w.\-]+)$", loc or "")
    if not m:
        raise ValueError("No release published yet")
    return m.group(1)


def _url_exists(url):
    try:
        _, code = _location(url)
        return code in (200, 301, 302, 303, 307, 308)
    except Exception:
        return False


def _push_listener(window):
    """Stay subscribed to the release channel; on a message, tell the UI to check GitHub now."""
    delay = 5
    while True:
        try:
            req = urllib.request.Request(f"https://ntfy.sh/{PUSH_TOPIC}/json", headers={"User-Agent": "DumpsPlayer"})
            with urllib.request.urlopen(req, timeout=120) as r:  # ntfy sends a keepalive every ~45 s
                delay = 5
                for raw in r:
                    try:
                        ev = json.loads(raw)
                    except ValueError:
                        continue
                    if ev.get("event") == "message":
                        try:
                            window.evaluate_js("window.onUpdatePush && window.onUpdatePush()")
                        except Exception:
                            pass
        except Exception:
            time.sleep(delay)
            delay = min(delay * 2, 300)


def _library_listener(window):
    """Stay subscribed to the team's live channel; on a change (exam uploaded, access edited,
    license revoked), re-sync at once so the library updates without any manual refresh."""
    delay = 5
    while True:
        ch = _load_config().get("channel")
        if not ch:
            time.sleep(10)  # not activated yet / no channel learned
            continue
        try:
            req = urllib.request.Request(f"https://ntfy.sh/{ch}/json", headers={"User-Agent": "DumpsPlayer"})
            with urllib.request.urlopen(req, timeout=120) as r:
                delay = 5
                for raw in r:
                    if _load_config().get("channel") != ch:
                        break  # reconnected to a different backend
                    try:
                        ev = json.loads(raw)
                    except ValueError:
                        continue
                    if ev.get("event") == "message":
                        try:
                            window.evaluate_js("window.onLibraryEvent && window.onLibraryEvent()")
                        except Exception:
                            pass
        except Exception:
            time.sleep(delay)
            delay = min(delay * 2, 120)


def _http_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "DumpsPlayer-Updater", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def _machine_id():
    """Stable per-computer id used to lock a license to one PC."""
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography") as k:
            return winreg.QueryValueEx(k, "MachineGuid")[0]
    except Exception:
        import socket
        return "h-" + hashlib.sha256(socket.gethostname().encode()).hexdigest()[:24]


def _device_name():
    try:
        import socket
        return socket.gethostname()
    except Exception:
        return "PC"


def cloud_call(action, key=None, timeout=60, **payload):
    """POST to the team backend. Never raises: returns {ok:False, offline:True} when unreachable."""
    if not CLOUD_URL:
        return {"ok": False, "error": "Standalone build", "offline": True}
    body = dict(payload, action=action)
    if key:
        body["key"] = key
        body["machine"] = _machine_id()
        body["device"] = _device_name()
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(CLOUD_URL, data=data, headers={"Content-Type": "application/json", "User-Agent": "DumpsPlayer"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except Exception as e:  # noqa: BLE001 - offline / proxy / server error
        return {"ok": False, "error": str(e), "offline": True}


def _ping_channel(kind):
    """Tell other PCs something changed, by posting to the team's notify channel directly.
    We do this from the app (not the Apps Script backend) because many Google Workspace accounts
    block the script from making outbound calls, while the apps can reach the channel fine."""
    ch = _load_config().get("channel")
    if not ch:
        return
    try:
        urllib.request.urlopen(urllib.request.Request(
            f"https://ntfy.sh/{ch}", data=str(kind).encode(), headers={"User-Agent": "DumpsPlayer"}), timeout=10)
    except Exception:  # noqa: BLE001
        pass


def _cloud_id(ex):
    """Stable library id for an exam: its official code, so the same exam from any PC is one entry."""
    meta = ex.get("meta") or {}
    cid = (meta.get("code") or "").strip() or _clean_name(ex.get("title"))
    return re.sub(r"[^\w.\-]+", "_", cid).strip("_")[:80] or "exam"


def resource(*parts):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, *parts)


def _atomic_write(path, text):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


class Api:
    def __init__(self):
        self._window = None
        self._lock = threading.Lock()
        self._cache = {}

    # ---------- library (read straight from the Drive; no local Exams folder) ----------
    def _cache_path(self, exam_id, version=""):
        safe = re.sub(r"[^\w.\-]+", "_", f"{exam_id}__{version}")[:120]
        return os.path.join(CACHE_DIR, f"{safe}.json")

    def _catalog(self):
        """The shared library, live from the backend: exactly the exams this license may see."""
        lic = self._license()
        if not (CLOUD_URL and lic):
            return self._cached_index()
        r = cloud_call("catalog", key=lic["key"])
        if not r.get("ok"):
            # offline or busy: the list as last seen, not only the exams already opened on this PC
            return (self._saved_catalog(lic["key"]) if r.get("offline") else None) or self._cached_index()
        out = []
        for e in r.get("exams", []):
            nums = e.get("numbers") or []
            out.append({
                "id": e["id"], "title": e.get("title", e["id"]),
                "meta": {"vendor": e.get("vendor", ""), "code": e["id"], "name": e.get("title", ""), "version": e.get("version", "")},
                "source": "", "added": 0, "count": e.get("count") or len(nums), "numbers": nums,
                "family": e.get("family", ""), "cloudId": e["id"], "version": e.get("version", ""), "shared": True,
            })
        out.sort(key=lambda e: e["title"])
        try:
            _atomic_write(CATALOG_FILE, json.dumps({"key": lic["key"], "exams": out}, ensure_ascii=False))
        except OSError:
            pass
        return out

    def _saved_catalog(self, key):
        """The library list saved by the last successful read with this license, or None."""
        try:
            with open(CATALOG_FILE, encoding="utf-8") as f:
                saved = json.load(f)
            return saved["exams"] if saved.get("key") == key else None
        except (OSError, ValueError, KeyError):
            return None

    def start_library(self):
        """What to show while the app starts, without waiting for the backend (it can take many seconds)."""
        lic = self._license()
        exams = self._saved_catalog(lic["key"]) if CLOUD_URL and lic else None
        return {"exams": exams, "folders": _load_config().get("folders_cache") or []}

    def _cached_index(self):
        """Fallback library from the local cache (standalone build, or offline)."""
        out, seen = [], set()
        for fn in (os.listdir(CACHE_DIR) if os.path.isdir(CACHE_DIR) else []):
            if not fn.endswith(".json"):
                continue
            try:
                with open(os.path.join(CACHE_DIR, fn), encoding="utf-8") as f:
                    ex = json.load(f)
            except Exception:
                continue
            qs = ex.get("questions", [])
            if not qs:
                continue
            cid = ex.get("cloudId") or _cloud_id(ex)
            if cid in seen:
                continue
            seen.add(cid)
            meta = ex.get("meta", {})
            out.append({"id": cid, "title": ex.get("title", cid), "meta": meta, "source": ex.get("source", ""),
                        "added": ex.get("added", 0), "count": len(qs), "numbers": [q["n"] for q in qs],
                        "family": ex.get("family") or _family(ex), "cloudId": cid,
                        "version": meta.get("version") or "", "shared": bool(ex.get("shared"))})
        out.sort(key=lambda e: e["title"])
        return out

    def list_exams(self):
        return self._catalog()

    def library_signature(self):
        return "|".join(sorted(f"{e['id']}:{e['version']}" for e in self.list_exams()))

    def get_exam(self, exam_id, version=""):
        """Full exam JSON: from the local cache if we have this version, else downloaded and cached."""
        cp = self._cache_path(exam_id, version)
        if os.path.exists(cp):
            try:
                with open(cp, encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
        lic = self._license()
        if CLOUD_URL and lic:
            r = self._download_exam(lic["key"], exam_id)
            if r.get("ok"):
                import base64
                ex = json.loads(base64.b64decode(r["data"]))
                pref = re.sub(r"[^\w.\-]+", "_", exam_id)[:80] + "__"
                try:
                    for fn in os.listdir(CACHE_DIR):   # drop older cached versions of this exam
                        if fn.startswith(pref):
                            try: os.remove(os.path.join(CACHE_DIR, fn))
                            except OSError: pass
                    _atomic_write(cp, json.dumps(ex, ensure_ascii=False))
                except OSError:
                    pass
                return ex
            raise RuntimeError(r.get("error") or "Could not download this exam from the library")
        pref = re.sub(r"[^\w.\-]+", "_", exam_id)[:80]
        for fn in (os.listdir(CACHE_DIR) if os.path.isdir(CACHE_DIR) else []):
            if fn.startswith(pref):
                with open(os.path.join(CACHE_DIR, fn), encoding="utf-8") as f:
                    return json.load(f)
        raise FileNotFoundError(exam_id)

    def _download_exam(self, key, exam_id):
        """The exam's base64 data. Big exams are kept in pieces on the Drive, so they are fetched one by one."""
        r = cloud_call("download", key=key, id=exam_id, multi=True, timeout=180)
        if not r.get("ok") or not r.get("parts"):
            return r
        n, pieces = r["parts"], []
        for seq in range(n):
            self._js("onDownloadProgress", {"id": exam_id, "done": seq, "total": n})
            p = self._call_retry("download_part", key=key, id=exam_id, rev=r["rev"], seq=seq, timeout=120)
            if not p.get("ok"):
                return {"ok": False, "error": f"Download failed on part {seq + 1} of {n}: {p.get('error') or 'unknown error'}"}
            pieces.append(p["data"])
        return {"ok": True, "data": "".join(pieces)}

    @staticmethod
    def _call_retry(action, **kw):
        """A cloud call that is safe to repeat: one flaky request shouldn't sink a whole exam."""
        r = {}
        for attempt in range(3):
            if attempt:
                time.sleep(2 * attempt)
            r = cloud_call(action, **kw)
            if r.get("ok"):
                return r
            if str(r.get("error", "")).startswith("Unknown action"):  # retrying can't help
                return dict(r, error="the library server is out of date. Its administrator needs to deploy the latest Code.gs.")
        return r

    def _js(self, handler, info):
        if self._window:
            try:
                self._window.evaluate_js(f"window.{handler} && window.{handler}({json.dumps(info)})")
            except Exception:
                pass

    def _progress(self, info):
        self._js("onImportProgress", info)

    # base64 bytes per POST when streaming a big exam. Exams embed images, so a 1000-question
    # dump can be tens of MB — far more than one Apps Script POST will accept before the socket
    # write times out. Anything above this is uploaded, stored and downloaded in ~3 MB pieces.
    UPLOAD_CHUNK = 3_000_000

    def _upload_exam(self, ex, progress=None):
        """Add a parsed exam to the shared library (with its question list), then ping other PCs."""
        lic = self._license()
        if not (CLOUD_URL and lic):
            return {"ok": False, "offline": True}
        import base64
        meta = ex.get("meta") or {}
        nums = [q["n"] for q in ex.get("questions", [])]
        ex = dict(ex, cloudId=_cloud_id(ex), family=_family(ex), version=meta.get("version") or "", shared=True)
        b64 = base64.b64encode(json.dumps(ex, ensure_ascii=False).encode()).decode()
        meta_fields = dict(key=lic["key"], id=ex["cloudId"], family=ex["family"], vendor=meta.get("vendor", ""),
                           title=ex.get("title", ""), version=ex["version"], count=len(nums), numbers=nums)
        if len(b64) <= self.UPLOAD_CHUNK:
            r = cloud_call("upload", data=b64, timeout=180, **meta_fields)
        else:
            r = self._upload_chunked(b64, meta_fields, progress)
        if r.get("ok"):
            try: _atomic_write(self._cache_path(ex["cloudId"], ex["version"]), json.dumps(ex, ensure_ascii=False))
            except OSError: pass
            _ping_channel("exam")
        return r

    def _upload_chunked(self, b64, meta_fields, progress=None):
        """Stream a large exam to the backend in ~3 MB pieces, then commit so it's recorded."""
        import uuid
        uid = uuid.uuid4().hex
        chunks = [b64[i:i + self.UPLOAD_CHUNK] for i in range(0, len(b64), self.UPLOAD_CHUNK)]
        n, files = len(chunks), []
        for seq, piece in enumerate(chunks):
            if progress:
                progress(seq, n, f"Uploading part {seq + 1} of {n}")
            r = self._call_retry("upload_part", key=meta_fields["key"], uid=uid, seq=seq, chunk=piece, timeout=120)
            if not r.get("ok"):
                return {"ok": False, "error": f"Upload failed on part {seq + 1} of {n}: {r.get('error') or 'unknown error'}"}
            files.append(r.get("file"))
        if progress:
            progress(n, n, "Finalizing upload")
        return self._call_retry("upload_commit", uid=uid, parts=n, files=files, timeout=300, **meta_fields)

    def import_file(self, path=None):
        if not path:
            res = self._window.create_file_dialog(
                webview.FileDialog.OPEN, allow_multiple=True,
                file_types=("Exam files (*.pdf;*.json)", "PDF files (*.pdf)", "Dumps Player JSON (*.json)"))
            if not res:
                return {"ok": False, "cancel": True}
            paths = list(res)
        else:
            paths = [path]
        added, errors = [], []
        for idx, p in enumerate(paths):
            name = os.path.basename(p)
            step = lambda done, total, stage="Reading page": self._progress(  # noqa: E731
                {"file": name, "index": idx, "count": len(paths), "done": done, "total": total, "stage": stage})
            try:
                step(0, 1, "Opening")
                if p.lower().endswith(".json"):
                    with open(p, encoding="utf-8") as f:
                        ex = json.load(f)
                    if "questions" not in ex:
                        raise ValueError("Not a Dumps Player exam file")
                    import interactive_data
                    interactive_data.apply(ex)
                else:
                    from pdf_parser import parse_pdf
                    ex = parse_pdf(p, progress=step)
                if not ex["questions"]:
                    raise ValueError("No questions found. The PDF must use 'QUESTION n / A. / Answer:' layout.")
                step(1, 1, "Uploading to the shared library")
                if CLOUD_URL and self._license():
                    r = self._upload_exam(ex, progress=step)
                    if not r.get("ok"):
                        raise ValueError(r.get("error") or "Could not add this exam to the shared library")
                    replaced = r.get("replaced")
                else:  # standalone build: keep it in the local cache
                    ex = dict(ex, cloudId=_cloud_id(ex), family=_family(ex),
                              version=(ex.get("meta") or {}).get("version") or "", added=time.time())
                    _atomic_write(self._cache_path(ex["cloudId"], ex["version"]), json.dumps(ex, ensure_ascii=False))
                    replaced = None
                added.append({"id": _cloud_id(ex), "title": ex["title"], "count": len(ex["questions"]),
                              "replaced": replaced, "shared": bool(CLOUD_URL and self._license())})
            except Exception as e:  # noqa: BLE001
                errors.append(f"{os.path.basename(p)}: {e}")
        return {"ok": bool(added), "added": added, "errors": errors}

    def export_exam(self, exam_id):
        ex = self.get_exam(exam_id)
        res = self._window.create_file_dialog(
            webview.FileDialog.SAVE, save_filename=f"{ex.get('title', 'exam')}.json",
            file_types=("Dumps Player JSON (*.json)",))
        if not res:
            return False
        _atomic_write(res if isinstance(res, str) else res[0], json.dumps(ex, ensure_ascii=False))
        return True

    def rename_exam(self, exam_id, title):
        return False  # titles come from the shared library; renaming is managed centrally

    def remove_exam(self, exam_id):
        """Remove from the shared library for everyone. Needs the admin secret, so a normal user can't."""
        lic = self._license()
        if CLOUD_URL and lic:
            r = cloud_call("delete_exam", key=lic["key"], id=exam_id)
            if r.get("ok"):
                _ping_channel("exam")
                return True
            return False
        # standalone: drop from the local cache
        pref = re.sub(r"[^\w.\-]+", "_", exam_id)[:80]
        for fn in (os.listdir(CACHE_DIR) if os.path.isdir(CACHE_DIR) else []):
            if fn.startswith(pref):
                try: os.remove(os.path.join(CACHE_DIR, fn))
                except OSError: pass
        return True

        # ---------- team backend (licensing + shared library) ----------
    def _license(self):
        return _load_config().get("license")

    def cloud_status(self):
        lic = self._license()
        return {"cloud": bool(CLOUD_URL), "activated": bool(lic),
                "key": (lic or {}).get("key", ""), "label": (lic or {}).get("label", ""),
                "scope": (lic or {}).get("exams", "*"), "last_sync": (lic or {}).get("last_sync", 0),
                "machine_short": _machine_id()[:8], "device": _device_name()}

    def activate_license(self, key):
        key = (key or "").strip().upper()
        if not CLOUD_URL:
            return {"ok": False, "error": "This build has no team backend."}
        if not key:
            return {"ok": False, "error": "Enter your license key."}
        r = cloud_call("activate", key=key)
        if not r.get("ok"):
            return {"ok": False, "error": r.get("error") or "Could not reach the server.", "offline": r.get("offline")}
        cfg = _load_config()
        cfg["license"] = {"key": key, "label": r.get("label", ""), "exams": r.get("exams", "*"),
                          "machine": _machine_id(), "activated": time.time(), "last_sync": 0}
        if r.get("channel"):
            cfg["channel"] = r["channel"]
        _save_config(cfg)
        return {"ok": True, "label": r.get("label", "")}

    def sign_out(self):
        cfg = _load_config()
        cfg.pop("license", None)
        _save_config(cfg)
        return {"ok": True}

    def get_folders(self):
        lic = self._license()
        if lic:
            r = cloud_call("get_folders", key=lic["key"])
            if r.get("ok"):
                cfg = _load_config()
                cfg["folders_cache"] = r["folders"]
                _save_config(cfg)
                return {"ok": True, "folders": r["folders"]}
        return {"ok": True, "folders": _load_config().get("folders_cache", []), "cached": True}

    def poll_changes(self):
        """Cheap check for the frequent poll: one call, returns a signature of the allowed exams so
        the UI only re-renders when the shared library (for this license) actually changed."""
        lic = self._license()
        if not (lic and CLOUD_URL):
            return {"ok": False, "offline": True}
        r = cloud_call("catalog", key=lic["key"])
        if not r.get("ok"):
            return {"ok": False, "offline": r.get("offline"), "revoked": not r.get("offline")}
        sig = "|".join(sorted(f"{e['id']}:{e.get('version', '')}" for e in r.get("exams", [])))
        return {"ok": True, "sig": sig}

    def _migrate_local(self):
        """One-time: push any exams from the old local Exams folder into the shared library, then
        delete that folder (the Drive is the source of truth now)."""
        cfg = _load_config()
        if cfg.get("migrated"):
            return
        try:
            if os.path.isdir(LIB_DIR):
                for fn in os.listdir(LIB_DIR):
                    if fn.endswith(".json"):
                        try:
                            with open(os.path.join(LIB_DIR, fn), encoding="utf-8") as f:
                                ex = json.load(f)
                            if ex.get("questions"):
                                self._upload_exam(ex)
                        except Exception:
                            pass
                import shutil
                shutil.rmtree(LIB_DIR, ignore_errors=True)
        except Exception:
            pass
        cfg = _load_config()
        cfg["migrated"] = True
        _save_config(cfg)

    def sync_library(self):
        """Validate the license, refresh folders/label, and migrate any leftover local exams once.
        Exams are read on demand (get_exam), not synced to disk."""
        lic = self._license()
        if not (lic and CLOUD_URL):
            return {"ok": False, "offline": True}
        key = lic["key"]
        chk = cloud_call("check", key=key)
        if not chk.get("ok"):
            if chk.get("offline"):
                return {"ok": False, "offline": True}
            return {"ok": False, "revoked": True, "error": chk.get("error")}
        cfg = _load_config()
        lic["label"] = chk.get("label", lic.get("label", ""))
        lic["exams"] = chk.get("exams", "*")
        if chk.get("channel"):
            cfg["channel"] = chk["channel"]
        folders = cloud_call("get_folders", key=key)
        if folders.get("ok"):
            cfg["folders_cache"] = folders["folders"]
        lic["last_sync"] = time.time()
        cfg["license"] = lic
        _save_config(cfg)
        self._migrate_local()
        folder_list = folders.get("folders") if folders.get("ok") else cfg.get("folders_cache", [])
        return {"ok": True, "scope": lic["exams"], "label": lic["label"], "folders": folder_list}

    # ---------- state (stats, sessions, history, settings) ----------
    def load_state(self):
        try:
            with open(STATE_FILE, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}

    def save_state(self, state):
        with self._lock:
            _atomic_write(STATE_FILE, json.dumps(state, ensure_ascii=False))
        return True

    def open_data_folder(self):
        os.startfile(LIB_DIR if (not CLOUD_URL and os.path.isdir(LIB_DIR)) else CACHE_DIR)
        return True

    # ---------- progress backup ----------
    def export_progress(self, state):
        res = self._window.create_file_dialog(
            webview.FileDialog.SAVE, save_filename=f"DumpsPlayer-progress-{datetime.date.today():%Y-%m-%d}.json",
            file_types=("Dumps Player progress (*.json)",))
        if not res:
            return False
        path = res if isinstance(res, str) else res[0]
        _atomic_write(path, json.dumps({"format": "dumpsplayer-progress-1", "state": state}, ensure_ascii=False))
        return True

    def import_progress(self):
        res = self._window.create_file_dialog(webview.FileDialog.OPEN, file_types=("Dumps Player progress (*.json)",))
        if not res:
            return None
        with open(res[0], encoding="utf-8") as f:
            data = json.load(f)
        state = data.get("state") if isinstance(data, dict) and "state" in data else data
        if not isinstance(state, dict) or not any(k in state for k in ("stats", "history", "settings")):
            raise ValueError("This is not a Dumps Player progress file")
        return state

    def open_backups(self):
        os.makedirs(BACKUP_DIR, exist_ok=True)
        os.startfile(BACKUP_DIR)
        return True

    # ---------- updates ----------
    def get_info(self):
        return {"version": VERSION, "repo": REPO, "frozen": bool(getattr(sys, "frozen", False))}

    def open_url(self, url):
        if url.startswith(f"https://github.com/{REPO}"):
            webbrowser.open(url)
        return True

    def check_update(self):
        """Find the newest release. Uses the github.com redirect (not the rate-limited API) so every
        PC can check every couple of minutes; the API is only asked for notes when there is an update."""
        try:
            tag = _latest_tag()
        except Exception as e:  # noqa: BLE001 - offline, proxy, repo missing...
            return {"ok": False, "error": str(e), "current": VERSION}
        info = {"ok": True, "current": VERSION, "latest": tag, "name": tag, "available": False,
                "notes": "", "page": f"https://github.com/{REPO}/releases/tag/v{tag}",
                "url": f"https://github.com/{REPO}/releases/download/v{tag}/{EXE_NAME}", "size": 0, "digest": None}
        if _ver(tag) <= _ver(VERSION):
            return info
        try:  # details (notes, size, checksum) - optional
            rel = _http_json(f"https://api.github.com/repos/{REPO}/releases/tags/v{tag}")
            asset = next((a for a in rel.get("assets", []) if a.get("name", "").lower() == EXE_NAME.lower()), None)
            if not asset:
                return info  # release is still uploading its exe; try again on the next check
            info.update(notes=(rel.get("body") or "").lstrip("﻿"), name=rel.get("name") or tag, url=asset.get("browser_download_url"),
                        size=asset.get("size") or 0, digest=asset.get("digest"), available=True)
        except Exception:  # API rate-limited: fall back to the direct download link
            info["available"] = _url_exists(info["url"])
        return info

    def _upd_progress(self, done, total):
        if self._window:
            try:
                self._window.evaluate_js(f"window.onUpdateProgress && window.onUpdateProgress({done}, {total})")
            except Exception:
                pass

    def download_update(self, url, size=0, digest=None):
        if not getattr(sys, "frozen", False):
            return {"ok": False, "error": "Updates install only in the packaged DumpsPlayer.exe"}
        if not str(url).startswith(f"https://github.com/{REPO}/releases/download/"):
            return {"ok": False, "error": "Refusing to download from an unexpected address"}
        dest = sys.executable + ".new"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "DumpsPlayer-Updater"})
            h = hashlib.sha256()
            done, last = 0, 0
            with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
                total = int(r.headers.get("Content-Length") or size or 0)
                while True:
                    chunk = r.read(256 * 1024)
                    if not chunk:
                        break
                    f.write(chunk)
                    h.update(chunk)
                    done += len(chunk)
                    if time.time() - last > 0.15:
                        last = time.time()
                        self._upd_progress(done, total)
            self._upd_progress(done, total or done)
            with open(dest, "rb") as f:
                if f.read(2) != b"MZ":
                    raise ValueError("The download is not a Windows program")
            if size and done != int(size):
                raise ValueError(f"Download incomplete ({done} of {size} bytes)")
            if digest and str(digest).startswith("sha256:") and digest.split(":", 1)[1].lower() != h.hexdigest():
                raise ValueError("Checksum mismatch - the download is damaged")
            self._pending = dest
            return {"ok": True}
        except Exception as e:  # noqa: BLE001
            try:
                os.remove(dest)
            except OSError:
                pass
            return {"ok": False, "error": str(e)}

    def install_update(self):
        new = getattr(self, "_pending", None)
        if not new or not os.path.exists(new):
            return {"ok": False, "error": "Nothing downloaded"}
        exe = sys.executable
        old = os.path.splitext(exe)[0] + ".old.exe"
        try:
            if os.path.exists(old):
                os.remove(old)
            os.replace(exe, old)  # Windows lets a running exe be renamed
            try:
                os.replace(new, exe)
            except OSError:
                os.replace(old, exe)  # roll back
                raise
        except OSError as e:
            return {"ok": False, "error": f"Could not replace the program file: {e}"}
        flags = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        env = os.environ.copy()
        env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"  # start the new exe as a fresh app, not as our child
        for k in list(env):
            if k.startswith(("_PYI_", "_MEI")):
                env.pop(k)
        subprocess.Popen([exe, "--updated"], close_fds=True, creationflags=flags, cwd=APP_DIR, env=env)
        threading.Timer(0.8, self._window.destroy).start()
        return {"ok": True}


def _selftest(window, out, scenario=None, hold=0):
    """Wait for the UI to boot, report what it rendered, then close."""
    result = {"ok": False}
    for _ in range(60):
        time.sleep(0.5)
        try:
            n = window.evaluate_js("document.querySelectorAll('.card, .w, .gate-card').length + '|' + document.title + '|' + JSON.stringify({b: typeof booted !== 'undefined' && booted, e: typeof S !== 'undefined' && S.exams.length, pv: !!window.pywebview, api: window.pywebview ? Object.keys(window.pywebview.api || {}) : null, err: window.__err || null})")
            result["last"] = n
            if n and not str(n).startswith("0|"):
                result = {"ok": True, "cards_title": n}
                window.evaluate_js(scenario or "startSession(S.exams.find(e => e.title.startsWith('NSE4')).id, {mode:'all', randQ:true, randA:true, training:true, explain:true, timer:true, minutes:120, pass:75, candidate:'selftest'})")
                for _ in range(40):
                    time.sleep(0.5)
                    q = window.evaluate_js("S.view === 'exam' ? document.querySelector('#qwrap').innerText.slice(0, 160) + ' | opts=' + document.querySelectorAll('.opt').length : ''")
                    if q:
                        result["question"] = q
                        break
                time.sleep(hold)
                result["report"] = window.evaluate_js("JSON.stringify(window.__report || null)")
                # remove the throwaway session again
                window.evaluate_js("S.state.sessions = S.state.sessions.filter(x => x.cfg.candidate !== 'selftest'); persist(true)")
                time.sleep(1)
                break
        except Exception as e:  # noqa: BLE001
            result["err"] = str(e)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f)
    window.destroy()


def main():
    args = sys.argv[1:]
    threading.Thread(target=_cleanup_old_exe, daemon=True).start()
    _daily_backup()
    api = Api()
    # CLI: DumpsPlayer.exe --import file.pdf [more.pdf]  -> adds to library, no window
    if args and args[0] == "--import":
        log = [api.import_file(p) for p in args[1:]]
        with open(os.path.join(DATA_DIR, "import.log"), "w", encoding="utf-8") as f:
            json.dump(log, f, indent=1)
        return
    window = webview.create_window(
        APP_NAME,
        url=resource("ui", "index.html"),
        js_api=api,
        width=1280,
        height=860,
        min_size=(900, 600),
        background_color="#0f172a",
        text_select=True,
    )
    api._window = window
    func, fargs = None, ()
    if len(args) >= 2 and args[0] == "--selftest":
        func, fargs = _selftest, (window, args[1], args[2] if len(args) > 2 else None, float(args[3]) if len(args) > 3 else 0)
    elif args and args[0].lower().endswith((".pdf", ".json")) and os.path.exists(args[0]):
        # "Open with" / drag file onto the exe -> import it, then show library
        def _open(path=args[0]):
            api.import_file(path)
            time.sleep(1.5)
            window.evaluate_js("refreshExams().then(renderLibrary)")
        func = _open
    if getattr(sys, "frozen", False) or "--push" in args:
        threading.Thread(target=_push_listener, args=(window,), daemon=True).start()
        threading.Thread(target=_library_listener, args=(window,), daemon=True).start()
    webview.start(func, fargs, debug="--debug" in args, private_mode=True)  # no browser cache: always load this build's UI


if __name__ == "__main__":
    main()
