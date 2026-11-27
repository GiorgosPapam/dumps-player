"""Parse exam-dump PDFs (Passleader / VCE-style layout) into a JSON exam structure.

Layout expected:
    QUESTION 12
    <stem text, may contain exhibit images>
    A. option
    B. option ...
    Answer: AB
    Explanation:
    <text / images>
"""
import base64
import re
from collections import Counter

import pymupdf

Q_RE = re.compile(r"^\s*QUESTION\s+(\d+)\s*$", re.I)
OPT_RE = re.compile(r"^\s*([A-J])\.(?:\s+(.*))?$")
ANS_RE = re.compile(r"^\s*(?:Correct\s+)?Answers?\s*:\s*(.*)$", re.I)
EXP_RE = re.compile(r"^\s*Explanation\s*:?\s*(.*)$", re.I)
SECTION_RE = re.compile(r"^\s*(Section|QUESTION\s+\d+\s*$)", re.I)
FILL_RE = re.compile(r"^\s*fill\s*(?:in\s*)?(?:the\s*)?blanks?\b", re.I)
DND_RE = re.compile(r"(drag\s+and\s+drop|drag\s+drop|hotspot|hot\s+spot|simulation)\s+question", re.I)
# options that refer to other options -> do not shuffle
NO_SHUFFLE_RE = re.compile(
    r"(all of the above|none of the above|both [a-j] and [a-j]|^[a-j] and [a-j]$|answers? [a-j]|options? [a-j]\b)",
    re.I,
)

HEADER_Y = 66   # content above this is page header
FOOTER_Y = 722  # content below this is page footer
NOISE_RE = re.compile(r"(passleader|Get Latest & Actual|^\s*https?://)", re.I)


def _repeated_xrefs(doc):
    cnt = Counter()
    for page in doc:
        for img in {i[0] for i in page.get_images(full=True)}:
            cnt[img] += 1
    limit = max(4, doc.page_count // 4)
    return {x for x, c in cnt.items() if c >= limit}


def _stream(doc, progress=None):
    """Yield ('text', line) and ('img', datauri) in reading order."""
    skip = _repeated_xrefs(doc)
    for pno, page in enumerate(doc):
        if progress:
            progress(pno + 1, doc.page_count)
        h = page.rect.height
        top, bottom = HEADER_Y * h / 792, FOOTER_Y * h / 792
        items = []
        # images via xref so we get original bytes and can drop logos
        for info in page.get_image_info(xrefs=True):
            xref = info.get("xref", 0)
            x0, y0, x1, y1 = info["bbox"]
            if xref in skip or y1 <= top or y0 >= bottom:
                continue
            if (x1 - x0) < 25 or (y1 - y0) < 15:
                continue
            try:
                if xref:
                    ex = doc.extract_image(xref)
                    data, ext = ex["image"], ex["ext"]
                    if ext not in ("png", "jpeg", "jpg", "gif", "bmp"):
                        pix = pymupdf.Pixmap(doc, xref)
                        if pix.n - pix.alpha >= 4:
                            pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
                        data, ext = pix.tobytes("png"), "png"
                else:
                    pix = page.get_pixmap(clip=pymupdf.Rect(x0, y0, x1, y1), dpi=150)
                    data, ext = pix.tobytes("png"), "png"
            except Exception:
                continue
            mime = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
            uri = f"data:{mime};base64," + base64.b64encode(data).decode()
            items.append((y0 + 4, x0, "img", uri))  # labels beside an image sort first
        for b in page.get_text("dict")["blocks"]:
            if b["type"] != 0:
                continue
            for line in b["lines"]:
                x0, y0, x1, y1 = line["bbox"]
                if y1 <= top + 2 or y0 >= bottom:
                    continue
                txt = "".join(s["text"] for s in line["spans"]).replace(" ", " ")
                txt = txt.replace("�", "'").rstrip()
                if NOISE_RE.search(txt):
                    continue
                items.append((y0, x0, "text", txt))
        items.sort(key=lambda t: (round(t[0], 0), t[1]))
        for _, _, kind, val in items:
            yield kind, val


def _join(lines):
    """Join wrapped PDF lines into paragraphs."""
    out, cur = [], ""
    for ln in lines:
        s = ln.strip()
        if not s:
            if cur:
                out.append(cur)
                cur = ""
            continue
        cur = (cur + " " + s) if cur else s
    if cur:
        out.append(cur)
    return "\n".join(out)


class _Seg:
    """Accumulates text lines and images into a segment list."""

    def __init__(self):
        self.parts = []  # list of ('text', [lines]) | ('img', uri)

    def text(self, line):
        if self.parts and self.parts[-1][0] == "text":
            self.parts[-1][1].append(line)
        else:
            self.parts.append(("text", [line]))

    def img(self, uri):
        self.parts.append(("img", uri))

    def build(self):
        res = []
        for kind, val in self.parts:
            if kind == "text":
                t = _join(val)
                if t:
                    res.append({"t": "text", "v": t})
            else:
                res.append({"t": "img", "v": val})
        return res


def parse_pdf(path, progress=None):
    doc = pymupdf.open(path)
    meta = {"vendor": "", "code": "", "name": "", "version": ""}
    first = doc[0].get_text()
    for key, lab in (("vendor", "Vendor"), ("code", "Exam Code"), ("name", "Exam Name"), ("version", "Version")):
        m = re.search(rf"{lab}\s*:\s*(.+)", first)
        if m:
            meta[key] = m.group(1).strip()

    questions = []
    q = None
    state = None  # stem | opt | ans | exp

    def finish():
        if not q:
            return
        opts = []
        for o in q["_opts"]:
            opts.append({"k": o["k"], "v": _join(o["lines"]), "imgs": o["imgs"]})
        ans = re.sub(r"[^A-J]", "", q["_ans"].upper())
        qtype = "single"
        stem = q["_stem"].build()
        stem_text = " ".join(s["v"] for s in stem if s["t"] == "text")
        if DND_RE.search(stem_text) or (not opts):
            qtype = "visual"
        elif len(ans) > 1:
            qtype = "multi"
        no_shuffle = any(NO_SHUFFLE_RE.search(o["v"]) for o in opts)
        if [o["v"].strip().lower() for o in opts] in (["true", "false"], ["false", "true"], ["yes", "no"]):
            no_shuffle = True  # keep True/False in a fixed order
        fill = None
        if not opts and FILL_RE.search(stem_text):
            # fill-in-the-blank: the answer is free text, e.g. "Answer: CAPWAP"
            raw = q["_ans"].strip() or next((s["v"].strip() for s in q["_ansseg"].build() if s["t"] == "text"), "")
            if raw:
                fill = {"kind": "fill", "rows": [{"label": "Answer", "answer": raw}]}
                qtype, ans = "fill", ""
        questions.append({
            "n": q["n"],
            "type": qtype,
            "stem": stem,
            "options": opts,
            "answer": list(ans),
            "answerParts": q["_ansseg"].build(),
            "explanation": q["_exp"].build(),
            "noShuffle": no_shuffle,
            "_explines": q["_explines"],
        })
        if fill:
            questions[-1]["interactive"] = fill
            questions[-1]["answerParts"] = []

    for kind, val in _stream(doc, progress):
        if kind == "text":
            m = Q_RE.match(val)
            if m:
                finish()
                q = {"n": int(m.group(1)), "_stem": _Seg(), "_opts": [], "_ans": "",
                     "_ansseg": _Seg(), "_exp": _Seg(), "_explines": []}
                state = "stem"
                continue
        if q is None:
            continue
        if kind == "img":
            if state == "opt":
                q["_opts"][-1]["imgs"].append(val)
            else:
                {"stem": q["_stem"], "ans": q["_ansseg"], "exp": q["_exp"]}[state].img(val)
            continue
        line = val
        if state in ("stem", "opt"):
            am = ANS_RE.match(line)
            if am:
                q["_ans"] = am.group(1)
                state = "ans"
                continue
            om = OPT_RE.match(line)
            expected = chr(ord("A") + len(q["_opts"]))
            if om and om.group(1) == expected:
                q["_opts"].append({"k": om.group(1), "lines": [om.group(2) or ""], "imgs": []})
                state = "opt"
                continue
            if state == "opt":
                if line.strip():
                    q["_opts"][-1]["lines"].append(line)
                else:
                    q["_opts"][-1]["lines"].append("")
            else:
                q["_stem"].text(line)
        elif state == "ans":
            em = EXP_RE.match(line)
            if em:
                state = "exp"
                if em.group(1).strip():
                    q["_exp"].text(em.group(1))
                    q["_explines"].append(em.group(1))
                continue
            if line.strip():
                q["_ansseg"].text(line)
        elif state == "exp":
            q["_exp"].text(line)
            q["_explines"].append(line)
    finish()

    # strip option-line blank trailing text that leaked into options
    for qq in questions:
        for o in qq["options"]:
            o["v"] = o["v"].strip()

    title = meta["code"] or re.sub(r"\.pdf$", "", path.replace("\\", "/").split("/")[-1], flags=re.I)
    exam = {
        "format": "dumpsplayer-1",
        "title": title,
        "meta": meta,
        "questions": questions,
    }
    try:
        import interactive_data
        interactive_data.apply(exam)  # hand-made answers (private data file) win
    except Exception:  # never fail an import because of the extras
        pass
    try:
        import auto_interactive
        stem_txt = lambda q: " ".join(x["v"] for x in q["stem"] if x["t"] == "text")  # noqa: E731
        auto_interactive.apply(exam, lambda q: bool(DND_RE.search(stem_txt(q))))
    except Exception:
        pass
    for qq in questions:
        qq.pop("_explines", None)
    return exam


if __name__ == "__main__":
    import json
    import sys

    ex = parse_pdf(sys.argv[1])
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(ex, f, ensure_ascii=False)
    print(len(ex["questions"]), "questions")
