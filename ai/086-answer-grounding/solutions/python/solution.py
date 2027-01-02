# L1: split on . ! ? followed by whitespace; a sentence's support is the best share of its
#     content words (lowercase, unique, no stopwords) found in any single source sentence.
# L2: numeric claims: extract numbers (commas, decimals, percents, not inside words) and
#     flag any whose value never appears in the sources.
# L3: entities are runs of capitalised words (a lone capitalised first word is ambiguous and
#     skipped); flag those the sources never mention as a whole, case-insensitive phrase.

STOPWORDS = frozenset([
    "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "for", "with", "by", "from", "is", "are",
    "was", "were", "be", "been", "it", "its", "this", "that", "these", "those", "as", "i", "you", "we", "they",
    "he", "she", "our", "your", "their", "not", "no", "do", "does", "did", "has", "have", "had", "will", "can",
    "may", "if", "then", "so", "than", "also",
])

WORD_RE = re.compile(r"[a-z]+|[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?")
NUMBER_RE = re.compile(r"(?<![A-Za-z0-9.])[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?%?(?![A-Za-z0-9])")
CAP_RE = re.compile(r"[A-Z][A-Za-z0-9&'-]*")
EDGE_PUNCT_RE = re.compile(r"^[^A-Za-z0-9]+|[^A-Za-z0-9]+$")


def _unique(items):
    return list(dict.fromkeys(items))


def split_sentences(text: str) -> List[str]:
    # Split only where . ! ? is followed by whitespace, so "3.5" stays whole.
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]


def content_words(text: str) -> List[str]:
    # Numbers stay whole and lose their thousands separators: "1,200" -> "1200".
    words = (w.replace(",", "") for w in WORD_RE.findall(text.lower()))
    return _unique(w for w in words if w not in STOPWORDS)


def sentence_support(sentence: str, sources: List[str]) -> float:
    words = content_words(sentence)
    if not words:
        return 1  # nothing to check
    best = 0
    # Compare with each source *sentence*: words scattered across a whole document prove nothing.
    for src in sources:
        for chunk in split_sentences(src):
            have = set(content_words(chunk))
            best = max(best, sum(w in have for w in words) / len(words))
    return best


def extract_numbers(text: str) -> List[dict]:
    return [{"raw": m.group(0), "value": float(re.sub(r"[,%]", "", m.group(0)))} for m in NUMBER_RE.finditer(text)]


def _entities_of_sentence(sentence):
    out = []
    run = []
    run_start = -1

    def flush():
        nonlocal run, run_start
        words = run
        if run_start == 0 and words and words[0].lower() in STOPWORDS:
            words = words[1:]
        all_stop = all(w.lower() in STOPWORDS for w in words)
        # A single capitalised word at the start of a sentence is usually just a capitalised word.
        ambiguous = run_start == 0 and len(run) == 1
        if words and not all_stop and not ambiguous:
            out.append(" ".join(words))
        run = []
        run_start = -1

    for i, tok in enumerate(sentence.split()):
        w = EDGE_PUNCT_RE.sub("", tok)
        if w and CAP_RE.fullmatch(w):
            if not run:
                run_start = i
            run.append(w)
            if tok[-1] in ',.;:!?)"':
                flush()  # punctuation ends a name
        elif run:
            flush()
    if run:
        flush()
    return out


def extract_entities(text: str) -> List[str]:
    return _unique(e for s in split_sentences(text) for e in _entities_of_sentence(s))


def _mentions(sources, phrase):
    pattern = re.compile(r"(^|[^a-z0-9])" + re.escape(phrase.lower()) + r"($|[^a-z0-9])")
    return any(pattern.search(s.lower()) for s in sources)


def check_grounding(answer: str, sources: List[str], opts: dict = None) -> dict:
    threshold = (opts or {}).get("threshold")
    if threshold is None:
        threshold = 0.5
    source_values = {n["value"] for s in sources for n in extract_numbers(s)}
    sentences = []
    for text in split_sentences(answer):
        score = sentence_support(text, sources)
        numbers = _unique(n["raw"] for n in extract_numbers(text) if n["value"] not in source_values)
        entities = _unique(e for e in _entities_of_sentence(text) if not _mentions(sources, e))
        sentences.append({
            "text": text,
            "score": score,
            "supported": score >= threshold and not numbers and not entities,
            "unsupportedNumbers": numbers,
            "unsupportedEntities": entities,
        })
    return {
        "sentences": sentences,
        "score": sum(s["score"] for s in sentences) / len(sentences) if sentences else 1,
        "grounded": all(s["supported"] for s in sentences),
        "unsupportedNumbers": _unique(n for s in sentences for n in s["unsupportedNumbers"]),
        "unsupportedEntities": _unique(e for s in sentences for e in s["unsupportedEntities"]),
    }
