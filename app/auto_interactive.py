"""Build drag-and-drop questions automatically from the answer written in the explanation.

Exam PDFs show drag-and-drop questions as pictures only, but the explanation often lists the
answer as text, for example:

    Protocol A -> Feature X               (arrow: ->, →, —>, =>)
    1 - First step                        (dash between a short label and the value)
    Category X: Box 1, Box 2              (one value for several boxes)

The left side becomes the answer box, the right side the item to drag there.
"""
import re

ARROW = re.compile(r"\s*(?:-+>|—+>|–+>|=>|→|⟶|➔|�>|'>)\s*")
DASH = re.compile(r"^(.{1,40}?)\s+[-–—]\s+(.+)$")
COLON = re.compile(r"^([A-Za-z][\w /()-]{1,30}):\s+(.+)$")


def _clean(t):
    return re.sub(r"\s+", " ", t).strip(" .;")


def _pairs(lines):
    """Read answer pairs from the top of the explanation; stop at the first prose line."""
    pairs, mode = [], None
    for raw in lines:
        line = _clean(raw)
        if not line:
            continue
        if ARROW.search(line) and mode in (None, "arrow"):
            parts = ARROW.split(line, maxsplit=1)
            if len(parts) == 2 and parts[0] and parts[1]:
                if pairs and re.search(r":\s+[A-Z]", parts[1]):
                    break  # "X -> Y: because ..." starts the detailed explanation after the answer list
                pairs.append((_clean(parts[0]), _clean(parts[1])))
                mode = "arrow"
                continue
        if mode in (None, "colon"):
            m = COLON.match(line)
            if m and len(m.group(1).split()) <= 4 and ("," in m.group(2) or mode == "colon"):
                for slot in m.group(2).split(","):
                    if _clean(slot):
                        pairs.append((_clean(slot), _clean(m.group(1))))
                mode = "colon"
                continue
        if mode in (None, "dash"):
            m = DASH.match(line)
            if m and len(m.group(1).split()) <= 5:
                pairs.append((_clean(m.group(1)), _clean(m.group(2))))
                mode = "dash"
                continue
        # a wrapped line continues the previous pair's value (long descriptions span lines)
        if pairs and mode == "arrow" and not line[0].isupper() and not line[0].isdigit():
            pairs[-1] = (pairs[-1][0], pairs[-1][1] + " " + line)
            continue
        if pairs:
            break
        return []  # explanation does not start with an answer list
    return pairs


def build(q):
    """Return a dragdrop spec for question q, or None if the explanation has no usable answer list."""
    lines = q.get("_explines")  # raw PDF lines (the stored explanation joins them into paragraphs)
    if lines is None:
        lines = [ln for seg in q.get("explanation") or [] if seg.get("t") == "text" for ln in seg["v"].split("\n")]
    pairs = _pairs(lines)
    if len(pairs) < 2 or len(pairs) > 12:
        return None
    labels = [p[0] for p in pairs]
    if len(set(labels)) != len(labels):
        pairs = [(b, a) for a, b in pairs]  # written "item -> box": turn it around
        labels = [p[0] for p in pairs]
        if len(set(labels)) != len(labels):
            return None
    if any(len(x) > 220 for p in pairs for x in p):
        return None
    items = list(dict.fromkeys(p[1] for p in pairs))
    reuse = len(items) < len(pairs)
    ordered = all(re.fullmatch(r"\d+", x) for x in labels)
    return {"kind": "dragdrop", "items": items, "slots": [{"label": a, "answer": b} for a, b in pairs],
            "reuse": reuse, "title": "Items", "slotTitle": "Answer area", "ordered": ordered, "auto": True}


def apply(exam, is_dnd):
    done = 0
    for q in exam.get("questions", []):
        if q.get("interactive") or q.get("type") != "visual" or not is_dnd(q):
            continue
        spec = build(q)
        if spec:
            q["interactive"] = spec
            q["type"] = "dragdrop"
            done += 1
    return done
