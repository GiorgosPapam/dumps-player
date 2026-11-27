r"""Interactive versions of drag-and-drop / hotspot questions.

In exam PDFs these questions are only pictures. Their items and answers can be supplied in a
private data file that is NOT part of the app or this repository:

    %APPDATA%\DumpsPlayer\interactive.json

Format: { "<exam code>|<question number>": spec, ... } where spec is one of

    {"kind": "dragdrop", "items": [...], "slots": [{"label": ..., "answer": <item>}], "reuse": bool,
     "title": ..., "slotTitle": ..., "ordered": bool}
    {"kind": "hotspot", "style": "tf" | "select", "rows": [{"label": ..., "choices": [...], "answer": ...}]}

When a PDF is imported, matching questions become interactive automatically. The last image of
the question stem (the empty "Answer Area") is replaced by the interactive widget.
Fill-in-the-blank questions need no data: the PDF parser detects them by itself.
"""
import json
import os

DATA_FILE = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"), "DumpsPlayer", "interactive.json")


def load():
    try:
        with open(DATA_FILE, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, ValueError):
        return {}
    data = {}
    for key, spec in raw.items():
        code, _, n = key.rpartition("|")
        if code and n.isdigit() and isinstance(spec, dict) and spec.get("kind") in ("dragdrop", "hotspot"):
            data[(code, int(n))] = spec
    return data


def apply(exam):
    """Attach interactive data to matching visual questions. Returns how many were converted."""
    data = load()
    if not data:
        return 0
    code = (exam.get("meta") or {}).get("code") or exam.get("title")
    done = 0
    for q in exam.get("questions", []):
        spec = data.get((code, q["n"]))
        if not spec or q.get("interactive"):
            continue
        imgs = [i for i, s in enumerate(q["stem"]) if s["t"] == "img"]
        if imgs:  # drop the empty "Answer Area" picture; the widget replaces it
            q["stem"].pop(imgs[-1])
        q["interactive"] = spec
        q["type"] = spec["kind"]
        q["answerParts"] = []
        done += 1
    return done
