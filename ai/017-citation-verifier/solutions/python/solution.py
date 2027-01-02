# Approach
# L1: find split points with one regex: a terminator (. ! ?) plus any citation markers right
#     after it, then whitespace not followed by "[". Citations are collected per sentence in
#     first-seen order and the markers are stripped from the cleaned text.
# L2: content words = lowercase Unicode word runs minus stopwords, deduped in order. A sentence's
#     support is the best overlap with any cited source that exists.
# L3: classify each counted, unsupported sentence as no-citation / missing-source / low-overlap
#     and compute supported / counted (1 when nothing is counted).
import unicodedata

STOPWORDS = set(
    ("a an the is are was were be been being it its of in on at to for and or but with as by this that these "
     "those from has have had do does did not no so than then there their they he she we you i").split(" ")
)

_MARKER = re.compile(r"\[([0-9]+(?:\s*,\s*[0-9]+)*)\]")
_SPLIT = re.compile(r"([.!?](?:\s*\[[0-9]+(?:\s*,\s*[0-9]+)*\])*)(\s+)(?!\[)")


def split_sentences(text: str) -> List[str]:
    text = text.strip()
    parts, last = [], 0
    for m in _SPLIT.finditer(text):
        parts.append(text[last:m.end(1)])
        last = m.end(2)
    parts.append(text[last:])
    return [p.strip() for p in parts if p.strip()]


def _numbers(sentence: str) -> List[int]:
    out: List[int] = []
    for m in _MARKER.finditer(sentence):
        for part in m.group(1).split(","):
            n = int(part.strip())
            if n not in out:
                out.append(n)
    return out


def parse_citations(answer: str) -> List[dict]:
    result = []
    for index, sentence in enumerate(split_sentences(answer)):
        text = _MARKER.sub("", sentence)
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r"\s+([.!?,;:])", r"\1", text).strip()
        result.append({"index": index, "text": text, "citations": _numbers(sentence)})
    return result


def _words(text: str) -> List[str]:
    words, cur = [], []
    for ch in text.lower():
        if unicodedata.category(ch)[0] in "LMN":
            cur.append(ch)
        elif cur:
            words.append("".join(cur))
            cur = []
    if cur:
        words.append("".join(cur))
    return words


def content_words(text: str) -> List[str]:
    return list(dict.fromkeys(w for w in _words(text) if w not in STOPWORDS))


def overlap_score(sentence: str, source: str) -> float:
    words = content_words(sentence)
    if not words:
        return 0
    src = set(content_words(source))
    return sum(1 for w in words if w in src) / len(words)


def _check_threshold(t) -> None:
    if not (isinstance(t, (int, float)) and 0 <= t <= 1):
        raise ValueError("threshold must be in [0, 1]")


def verify_citations(answer: str, sources: List[dict], opts: dict = None) -> List[dict]:
    threshold = (opts or {}).get("threshold", 0.5)
    _check_threshold(threshold)
    by_id = {s["id"]: s["text"] for s in sources}
    checks = []
    for s in parse_citations(answer):
        missing = [i for i in s["citations"] if i not in by_id]
        best_score, best_id = 0, None
        for i in s["citations"]:
            if i not in by_id:
                continue
            score = overlap_score(s["text"], by_id[i])
            if best_id is None or score > best_score:  # ties keep the first cited
                best_score, best_id = score, i
        checks.append(dict(s, missingIds=missing, bestScore=best_score, bestSourceId=best_id,
                           supported=best_id is not None and best_score >= threshold))
    return checks


def report(answer: str, sources: List[dict], opts: dict = None) -> dict:
    opts = opts or {}
    require_citation = opts.get("requireCitation", True)
    sentences = verify_citations(answer, sources, opts)
    unsupported = []
    counted = supported = 0
    for s in sentences:
        if not s["citations"] and not require_citation:
            continue  # uncited sentences are out of scope
        counted += 1
        if s["supported"]:
            supported += 1
            continue
        if not s["citations"]:
            reason = "no-citation"
        elif s["bestSourceId"] is None:
            reason = "missing-source"
        else:
            reason = "low-overlap"
        unsupported.append({"index": s["index"], "text": s["text"], "bestScore": s["bestScore"], "reason": reason})
    return {"sentences": sentences, "unsupported": unsupported,
            "supportRate": 1 if counted == 0 else supported / counted}
