# L1: find sentence ends with a regex (skipping abbreviations like "Dr." and "e.g."), keep the
#     longest prefix that fits; else cut at the last whitespace + "…"; else a hard cut + "…".
#     Lengths are JavaScript lengths (UTF-16 units); cutting by code points never splits an emoji.
# L2: stop sequences: cut at the earliest (longest on ties). Markdown repair: drop an empty last
#     bullet and an unfinished trailing link, remove an unpaired ** or ` outside fenced code,
#     close an open ``` fence. cleanOutput = stop sequences -> truncate -> markdown repair.
# L3: bullets: keep only bullet lines, normalise markers to "- ", trim to max, check min.
#     json: unwrap a code fence or surrounding prose, retry without trailing commas, check the
#     required keys, optionally drop extra keys, re-serialise compactly.

import json

ABBREVIATIONS = {"mr", "mrs", "ms", "dr", "prof", "sr", "jr", "vs", "e.g", "i.e"}
ELLIPSIS = "\u2026"
_SENTENCE_END = re.compile(r"[.!?]+[\"'\u201d\u2019)\]]*(?=\s|\Z)")
_WORD_BEFORE = re.compile(r"([A-Za-z.]+)\Z")


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def _js_len(s: str) -> int:
    """Length in UTF-16 code units, as JavaScript counts it."""
    return len(s) + sum(1 for ch in s if ord(ch) > 0xFFFF)


def _fit(s: str, units: int) -> int:
    """Largest code-point index whose prefix is at most `units` UTF-16 units long."""
    used = 0
    for i, ch in enumerate(s):
        used += 2 if ord(ch) > 0xFFFF else 1
        if used > units:
            return i
    return len(s)


def _sentence_ends(text: str) -> List[int]:
    """End offsets (exclusive) of every sentence in the text."""
    ends = []
    for m in _SENTENCE_END.finditer(text):
        punct = m.group()
        if punct.startswith(".") and not punct.startswith(".."):
            w = _WORD_BEFORE.search(text, 0, m.start())
            if w and w.group(1).lower() in ABBREVIATIONS:
                continue  # "Dr." or "e.g." is not the end of a sentence
        ends.append(m.end())
    return ends


def truncate_at_sentence(text: str, max_chars: float) -> str:  # L1
    if not _is_int(max_chars) or max_chars < 1:
        raise ValueError("maxChars must be a positive integer")
    max_chars = int(max_chars)
    if _js_len(text) <= max_chars:
        return text

    # 1. the longest prefix that ends a sentence
    limit = _fit(text, max_chars)
    fit = [e for e in _sentence_ends(text) if e <= limit]
    if fit:
        cut = text[:fit[-1]].rstrip()
        if cut:
            return cut

    # 2. the last whole word, plus an ellipsis (which takes one unit)
    room = max_chars - 1
    window = text[:_fit(text, room + 1)]
    space = re.search(r"\s\S*\Z", window)
    if space and space.start() > 0:
        cut = text[:space.start()].rstrip()
        if cut:
            return cut + ELLIPSIS

    # 3. hard cut; slicing whole code points never splits a surrogate pair
    return text[:_fit(text, room)] + ELLIPSIS


def strip_stop_sequences(text: str, stops: List[str]) -> dict:  # L2
    best, stopped = -1, None
    for s in stops:
        if not s:
            continue
        i = text.find(s)
        if i == -1:
            continue
        if best == -1 or i < best or (i == best and len(s) > len(stopped)):
            best, stopped = i, s
    return {"text": text if stopped is None else text[:best], "stopped": stopped}


def _fenced_ranges(text: str) -> Tuple[List[Tuple[int, int]], bool]:
    """[start, end) ranges covered by ``` fenced blocks; an unclosed block runs to the end."""
    ranges, open_at = [], -1
    for m in re.finditer(r"^[ \t]*```", text, re.MULTILINE):
        if open_at == -1:
            open_at = m.start()
        else:
            line_end = text.find("\n", m.start())
            ranges.append((open_at, len(text) if line_end == -1 else line_end))
            open_at = -1
    if open_at != -1:
        ranges.append((open_at, len(text)))
    return ranges, open_at != -1


def _in_ranges(i: int, ranges) -> bool:
    return any(s <= i < e for s, e in ranges)


_EMPTY_BULLET = re.compile(r"(?:^|\n)[ \t]*(?:[-*+]|\d+[.)])[ \t]*\Z")
_INCOMPLETE_LINK = re.compile(r"\[([^\]\n]*)\]\([^)\s]*\Z")


def fix_dangling_markdown(input: str) -> dict:  # L2
    fixes = []
    text = input.rstrip()

    if _EMPTY_BULLET.search(text):
        text = _EMPTY_BULLET.sub("", text).rstrip()
        fixes.append("removed-empty-bullet")

    if _INCOMPLETE_LINK.search(text):
        text = _INCOMPLETE_LINK.sub(r"\1", text)
        fixes.append("removed-incomplete-link")

    ranges, is_open = _fenced_ranges(text)
    bold, i = [], 0
    while i < len(text) - 1:
        if text[i] == "*" and text[i + 1] == "*" and not _in_ranges(i, ranges):
            bold.append(i)
            i += 1
        i += 1
    if len(bold) % 2 == 1:
        at = bold[-1]
        text = text[:at] + text[at + 2:]
        fixes.append("removed-dangling-bold")

    ranges, _ = _fenced_ranges(text)  # removing ** may have shifted positions
    ticks = [
        i for i, ch in enumerate(text)
        if ch == "`"
        and (i == 0 or text[i - 1] != "`")
        and (i + 1 == len(text) or text[i + 1] != "`")
        and not _in_ranges(i, ranges)
    ]
    if len(ticks) % 2 == 1:
        at = ticks[-1]
        text = text[:at] + text[at + 1:]
        fixes.append("removed-dangling-backtick")

    if is_open:
        text += "\n```"
        fixes.append("closed-code-fence")
    return {"text": text, "fixes": fixes}


def clean_output(text: str, opts: dict = None) -> dict:  # L2
    opts = opts or {}
    fixes, out = [], text
    if opts.get("stopSequences") is not None:
        r = strip_stop_sequences(out, opts["stopSequences"])
        if r["stopped"] is not None:
            fixes.append("stripped-stop-sequence")
        out = r["text"]
    if opts.get("maxChars") is not None:
        t = truncate_at_sentence(out, opts["maxChars"])
        if t != out:
            fixes.append("truncated")
        out = t
    # markdown repair last: truncation is what usually leaves things dangling
    md = fix_dangling_markdown(out)
    return {"text": md["text"], "fixes": fixes + md["fixes"]}


_BULLET = re.compile(r"^\s*(?:[-*+\u2022]|\d+[.)])\s+(.*\S)\s*\Z")


def _enforce_bullets(text: str, spec: dict) -> dict:
    lo, hi = spec.get("min"), spec.get("max")
    if (lo is not None and lo < 0) or (hi is not None and hi < 1) or (lo is not None and hi is not None and lo > hi):
        raise ValueError("invalid bullet limits")
    fixes, problems, items = [], [], []
    dropped = normalized = False
    for line in text.split("\n"):
        if not line.strip():
            continue
        m = _BULLET.match(line)
        if not m:
            dropped = True  # preamble like "Here are the points:"
            continue
        if not re.match(r"- \S", line) or line != line.rstrip():
            normalized = True
        items.append(m.group(1))
    if dropped:
        fixes.append("removed-non-bullet-lines")
    if normalized:
        fixes.append("normalized-bullets")
    if hi is not None and len(items) > hi:
        items = items[:int(hi)]
        fixes.append("trimmed-bullets")
    if not items:
        problems.append("no-bullets")
    elif lo is not None and len(items) < lo:
        problems.append("too-few-bullets")
    return {"ok": not problems, "text": "\n".join(f"- {i}" for i in items), "fixes": fixes, "problems": problems}


def _enforce_json(text: str, spec: dict) -> dict:
    fixes, problems = [], []
    invalid = {"ok": False, "text": text, "fixes": fixes, "problems": ["invalid-json"]}
    body = text.strip()

    fence = re.match(r"```[a-zA-Z]*\s*\n?([\s\S]*?)\n?```\Z", body)
    if fence:
        body = fence.group(1).strip()
        fixes.append("removed-code-fence")
    if not (body.startswith("{") and body.endswith("}")):
        s, e = body.find("{"), body.rfind("}")
        if s == -1 or e < s:
            return invalid
        body = body[s:e + 1]
        fixes.append("extracted-json")

    try:
        obj = json.loads(body)
    except ValueError:
        try:
            obj = json.loads(re.sub(r",\s*([}\]])", r"\1", body))  # most common LLM slip
            fixes.append("removed-trailing-commas")
        except ValueError:
            return invalid

    required = spec["requiredKeys"]
    problems.extend(f"missing-key:{k}" for k in required if k not in obj)
    if spec.get("allowExtraKeys") is False:
        extra = [k for k in obj if k not in required]
        if extra:
            for k in extra:
                del obj[k]
            fixes.append("removed-extra-keys")
    out = json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
    return {"ok": not problems, "text": out, "fixes": fixes, "problems": problems}


def enforce_format(text: str, spec: Any) -> dict:  # L3
    return _enforce_bullets(text, spec) if spec["kind"] == "bullets" else _enforce_json(text, spec)
