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


def _http_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "DumpsPlayer-Updater", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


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
    def _index(self):
        out = []
        for fn in os.listdir(LIB_DIR):
            if not fn.endswith(".json"):
                continue
            p = os.path.join(LIB_DIR, fn)
            try:
                with open(p, encoding="utf-8") as f:
                    ex = json.load(f)
            except Exception:
                continue
            qs = ex.get("questions", [])
            out.append({
                "id": fn[:-5],
                "title": ex.get("title", fn[:-5]),
                "meta": ex.get("meta", {}),
                "source": ex.get("source", ""),
                "added": ex.get("added", 0),
                "count": len(qs),
                "numbers": [q["n"] for q in qs],
            })
        out.sort(key=lambda e: e["added"])
        return out

    def list_exams(self):
        return self._index()

    def get_exam(self, exam_id):
        p = os.path.join(LIB_DIR, f"{exam_id}.json")
        with open(p, encoding="utf-8") as f:
            return json.load(f)

    def _save_exam(self, ex, source):
        base = _clean_name(ex.get("title"))
        ex_id, i = base, 2
        while os.path.exists(os.path.join(LIB_DIR, f"{ex_id}.json")):
            ex_id = f"{base} ({i})"
            i += 1
        ex["source"] = source
        ex["added"] = time.time()
        _atomic_write(os.path.join(LIB_DIR, f"{ex_id}.json"), json.dumps(ex, ensure_ascii=False))
        return ex_id

    def _progress(self, info):
        if self._window:
            try:
                self._window.evaluate_js(f"window.onImportProgress && window.onImportProgress({json.dumps(info)})")
            except Exception:
                pass

    def import_file(self, path=None):
        if not path:
            res = self._window.create_file_dialog(
                webview.FileDialog.OPEN,
                allow_multiple=True,
                file_types=("Exam files (*.pdf;*.json)", "PDF files (*.pdf)", "Dumps Player JSON (*.json)"),
            )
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
                added.append({"id": self._save_exam(ex, p), "title": ex["title"], "count": len(ex["questions"])})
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
        path = res if isinstance(res, str) else res[0]
        _atomic_write(path, json.dumps(ex, ensure_ascii=False))
        return True

    def rename_exam(self, exam_id, title):
        ex = self.get_exam(exam_id)
        ex["title"] = title
        _atomic_write(os.path.join(LIB_DIR, f"{exam_id}.json"), json.dumps(ex, ensure_ascii=False))
        return True

    def remove_exam(self, exam_id):
        p = os.path.join(LIB_DIR, f"{exam_id}.json")
        if os.path.exists(p):
            os.remove(p)
        return True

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
            n = window.evaluate_js("document.querySelectorAll('.card, .w').length + '|' + document.title + '|' + JSON.stringify({b: typeof booted !== 'undefined' && booted, e: typeof S !== 'undefined' && S.exams.length, pv: !!window.pywebview, api: window.pywebview ? Object.keys(window.pywebview.api || {}) : null, err: window.__err || null})")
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
    webview.start(func, fargs, debug="--debug" in args, private_mode=True)  # no browser cache: always load this build's UI


if __name__ == "__main__":
    main()
