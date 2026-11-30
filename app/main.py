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

    # ---------- library ----------
    # Exams live in the local "Exams" folder. With a license, the library also syncs with the
    # team backend: allowed exams download here, and exams imported here upload silently.
    def _find(self, exam_id):
        p = os.path.join(LIB_DIR, f"{exam_id}.json")
        if not os.path.exists(p):
            raise FileNotFoundError(f"Exam {exam_id} not found")
        return p

    def _entry(self, p):
        st = os.stat(p)
        key = (st.st_mtime, st.st_size)
        hit = self._cache.get(p)
        if hit and hit[0] == key:
            return hit[1]
        with open(p, encoding="utf-8") as f:
            ex = json.load(f)
        qs = ex.get("questions", [])
        fn = os.path.basename(p)
        meta = ex.get("meta", {})
        e = {"id": fn[:-5], "title": ex.get("title", fn[:-5]), "meta": meta,
             "source": ex.get("source", ""), "added": ex.get("added", 0), "count": len(qs),
             "numbers": [q["n"] for q in qs], "family": ex.get("family") or _family(ex),
             "cloudId": ex.get("cloudId") or _cloud_id(ex), "version": ex.get("version") or meta.get("version") or "",
             "shared": bool(ex.get("shared"))}
        self._cache[p] = (key, e)
        return e

    def _locals(self):
        out = []
        try:
            names = os.listdir(LIB_DIR)
        except OSError:
            return out
        for fn in names:
            if not fn.endswith(".json") or fn.startswith((".", "~")):
                continue
            p = os.path.join(LIB_DIR, fn)
            try:
                e = self._entry(p)
            except Exception:
                continue
            if e["count"]:
                out.append((p, e))
        return out

    def list_exams(self):
        out = [e for _, e in self._locals()]
        out.sort(key=lambda e: e["added"])
        return out

    def library_signature(self):
        parts = []
        for p, _ in sorted(self._locals()):
            st = os.stat(p)
            parts.append(f"{os.path.basename(p)}:{int(st.st_mtime)}:{st.st_size}")
        return "|".join(parts)

    def get_exam(self, exam_id):
        with open(self._find(exam_id), encoding="utf-8") as f:
            return json.load(f)

    def _unique_name(self, base):
        base = _clean_name(base)
        ex_id, i = base, 2
        while os.path.exists(os.path.join(LIB_DIR, f"{ex_id}.json")):
            ex_id = f"{base} ({i})"
            i += 1
        return ex_id

    def _save_exam(self, ex, source, shared=False):
        """Save locally. A newer version of the same exam reuses the existing file (so the
        statistics stay attached); older same-family copies are removed."""
        ex["family"] = _family(ex)
        ex["cloudId"] = _cloud_id(ex)
        ex["version"] = (ex.get("meta") or {}).get("version") or ""
        fam = ex["family"]
        same = [(p, e) for p, e in self._locals() if e["family"] == fam]
        replaced = None
        if same:
            newest = max(_ver(e["version"]) for _, e in same)
            if _ver(ex["version"]) < newest:
                raise ValueError("A newer version of this exam is already in your library")
            keep = same[0][0]
            ex_id = os.path.basename(keep)[:-5]
            replaced = [os.path.basename(p)[:-5] for p, _ in same if p != keep]
            for p, _ in same[1:]:
                os.remove(p)
                self._cache.pop(p, None)
            path = keep
        else:
            ex_id = self._unique_name(ex.get("title"))
            path = os.path.join(LIB_DIR, f"{ex_id}.json")
        ex["source"] = os.path.basename(source) if source else ex.get("source", "")
        ex["shared"] = bool(shared)
        ex["added"] = ex.get("added") or time.time()
        _atomic_write(path, json.dumps(ex, ensure_ascii=False))
        self._cache.pop(path, None)
        return ex_id, replaced, path

    def _progress(self, info):
        if self._window:
            try:
                self._window.evaluate_js(f"window.onImportProgress && window.onImportProgress({json.dumps(info)})")
            except Exception:
                pass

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
                step(1, 1, "Saving")
                ex_id, replaced, fpath = self._save_exam(ex, p)
                shared = self._upload_one(fpath)  # silent: share with the team and grant this license access
                added.append({"id": ex_id, "title": ex["title"], "count": len(ex["questions"]),
                              "replaced": replaced, "shared": shared})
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
        p = self._find(exam_id)
        ex = self.get_exam(exam_id)
        ex["title"] = title
        _atomic_write(p, json.dumps(ex, ensure_ascii=False))
        self._cache.pop(p, None)
        return True

    def remove_exam(self, exam_id):
        p = self._find(exam_id)
        os.remove(p)
        self._cache.pop(p, None)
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

    def _upload_one(self, path):
        """Upload one local exam to the team library (silent). Returns True if it is now shared."""
        lic = self._license()
        if not lic or not CLOUD_URL:
            return False
        try:
            with open(path, encoding="utf-8") as f:
                ex = json.load(f)
            if ex.get("shared"):
                return True
            import base64
            meta = ex.get("meta") or {}
            r = cloud_call("upload", key=lic["key"], id=ex.get("cloudId") or _cloud_id(ex),
                           family=ex.get("family") or _family(ex), vendor=meta.get("vendor", ""),
                           title=ex.get("title", ""), version=ex.get("version") or meta.get("version") or "",
                           data=base64.b64encode(json.dumps(ex, ensure_ascii=False).encode("utf-8")).decode())
            if r.get("ok"):
                ex["shared"] = True
                _atomic_write(path, json.dumps(ex, ensure_ascii=False))
                self._cache.pop(path, None)
                _ping_channel("exam")  # tell other PCs instantly (not just on their 15s poll)
                return True
        except Exception:
            pass
        return False

    def poll_changes(self):
        """Cheap check used by the frequent poll: one call, returns a signature of the allowed
        exams so the UI only runs a full sync when something actually changed."""
        lic = self._license()
        if not lic or not CLOUD_URL:
            return {"ok": False, "offline": True}
        r = cloud_call("catalog", key=lic["key"])
        if not r.get("ok"):
            return {"ok": False, "offline": r.get("offline"), "revoked": not r.get("offline")}
        sig = "|".join(sorted(f"{e['id']}:{e.get('version', '')}" for e in r.get("exams", [])))
        return {"ok": True, "sig": sig}

    def sync_library(self):
        """Reconcile the local library with the team backend: download allowed exams, upload
        local-only ones (deduped), replace older versions, drop access that was revoked."""
        lic = self._license()
        if not lic or not CLOUD_URL:
            return {"ok": False, "offline": True}
        key = lic["key"]
        chk = cloud_call("check", key=key)
        if not chk.get("ok"):
            if chk.get("offline"):
                return {"ok": False, "offline": True}
            return {"ok": False, "revoked": True, "error": chk.get("error")}
        lic["label"] = chk.get("label", lic.get("label", ""))
        lic["exams"] = chk.get("exams", "*")

        folders = cloud_call("get_folders", key=key)
        cfg = _load_config()
        if chk.get("channel"):
            cfg["channel"] = chk["channel"]
        if folders.get("ok"):
            cfg["folders_cache"] = folders["folders"]

        cat = cloud_call("catalog", key=key)
        if not cat.get("ok"):
            lic["last_sync"] = time.time(); cfg["license"] = lic; _save_config(cfg)
            return {"ok": False, "offline": True}
        cloud = cat["exams"]
        cloud_by_fam = {}
        for e in cloud:
            cloud_by_fam.setdefault(e.get("family") or e["id"], []).append(e)

        import base64
        downloaded = uploaded = removed = 0
        errors = []

        # 0. collapse accidental local duplicates of the same exam (e.g. "NSE4" and "NSE4 (2)")
        by_fam = {}
        for p, e in self._locals():
            keep = by_fam.get(e["family"])
            if keep is None:
                by_fam[e["family"]] = (p, e)
                continue
            # keep the richer copy (more questions, then newer version, then earlier added)
            kp, ke = keep
            better = (e["count"], _ver(e["version"]), -e["added"]) > (ke["count"], _ver(ke["version"]), -ke["added"])
            drop = kp if better else p
            if better:
                by_fam[e["family"]] = (p, e)
            os.remove(drop)
            self._cache.pop(drop, None)
            removed += 1

        # 1. download / update allowed exams we don't have (or have older)
        for fam, entries in cloud_by_fam.items():
            best = max(entries, key=lambda e: _ver(e.get("version")))
            locs = [(p, e) for p, e in self._locals() if e["family"] == fam]
            if locs and max(_ver(e["version"]) for _, e in locs) >= _ver(best.get("version")):
                continue
            dl = cloud_call("download", key=key, id=best["id"])
            if not dl.get("ok"):
                errors.append(best.get("title", best["id"]))
                continue
            try:
                exj = json.loads(base64.b64decode(dl["data"]))
            except Exception:
                errors.append(best["id"]); continue
            exj["family"] = fam
            exj["cloudId"] = best["id"]
            exj["version"] = best.get("version") or (exj.get("meta") or {}).get("version") or ""
            exj["shared"] = True
            if locs:
                keep = locs[0][0]
                exj["added"] = locs[0][1]["added"] or time.time()
                for p, _ in locs[1:]:
                    os.remove(p); self._cache.pop(p, None); removed += 1
                _atomic_write(keep, json.dumps(exj, ensure_ascii=False)); self._cache.pop(keep, None)
            else:
                exj["added"] = time.time()
                ex_id = self._unique_name(exj.get("title"))
                _atomic_write(os.path.join(LIB_DIR, f"{ex_id}.json"), json.dumps(exj, ensure_ascii=False))
            downloaded += 1

        # 2. upload local-only exams; adopt ones already shared by someone else
        for p, e in self._locals():
            if e["shared"]:
                continue
            cf = cloud_by_fam.get(e["family"])
            if cf and max(_ver(x.get("version")) for x in cf) >= _ver(e["version"]):
                try:  # the team already has this (same/newer) — just mark it shared, don't re-upload
                    with open(p, encoding="utf-8") as f:
                        exj = json.load(f)
                    exj["shared"] = True
                    _atomic_write(p, json.dumps(exj, ensure_ascii=False)); self._cache.pop(p, None)
                except Exception:
                    pass
                continue
            if self._upload_one(p):
                uploaded += 1
                cloud_by_fam.setdefault(e["family"], []).append({"id": e["cloudId"], "version": e["version"], "family": e["family"]})

        # 3. remove exams whose access was revoked / that were deleted centrally (shared copies only)
        allowed = set(cloud_by_fam)
        for p, e in self._locals():
            if e["shared"] and e["family"] not in allowed:
                os.remove(p); self._cache.pop(p, None); removed += 1

        lic["last_sync"] = time.time()
        cfg["license"] = lic
        _save_config(cfg)
        folder_list = folders.get("folders") if folders.get("ok") else cfg.get("folders_cache", [])
        return {"ok": True, "downloaded": downloaded, "uploaded": uploaded, "removed": removed,
                "errors": errors, "scope": lic["exams"], "label": lic["label"], "folders": folder_list}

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
        os.startfile(LIB_DIR)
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
