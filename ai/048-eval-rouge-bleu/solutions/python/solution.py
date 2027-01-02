# Approach
# L1: tokens are runs of letters/digits after lowercasing. LCS is the classic DP with two
#     rolling rows (O(|b|) memory); ROUGE-L turns it into precision, recall and F1.
# L2: per n, count the candidate's n-grams with Counter and clip each by its max count in any
#     single reference. BLEU = brevity penalty x geometric mean of the clipped precisions,
#     with r = the reference length closest to c (shorter on ties).
# L3: add1 smoothing adds 1 to match and total for n >= 2. Corpus BLEU sums match_n, total_n,
#     c and r over all pairs first, then scores the sums once.

WORD = re.compile(r"[^\W_]+")  # letters and digits, like /[\p{L}\p{N}]+/u


def tokenize(s: str) -> List[str]:
    return WORD.findall(s.lower())


def lcs_length(a: List[str], b: List[str]) -> int:
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0] * (len(b) + 1)
        for j, y in enumerate(b, 1):
            cur[j] = prev[j - 1] + 1 if x == y else max(prev[j], cur[j - 1])
        prev = cur
    return prev[-1]


def rouge_l(candidate: str, reference: str) -> dict:
    c, r = tokenize(candidate), tokenize(reference)
    lcs = lcs_length(c, r)
    if lcs == 0:
        return {"precision": 0, "recall": 0, "f1": 0}
    precision, recall = lcs / len(c), lcs / len(r)
    return {"precision": precision, "recall": recall, "f1": 2 * precision * recall / (precision + recall)}


def _ngrams(tokens: List[str], n: int) -> Counter:
    return Counter(tuple(tokens[i:i + n]) for i in range(len(tokens) - n + 1))


def _closest_ref_length(c: int, refs: List[List[str]]) -> int:
    return min((len(r) for r in refs), key=lambda length: (abs(length - c), length))


def _stats(candidate: str, references: List[str], max_n: int) -> dict:
    if not references:
        raise ValueError("at least one reference is required")
    cand = tokenize(candidate)
    refs = [tokenize(r) for r in references]
    matches, totals = [], []
    for n in range(1, max_n + 1):
        max_ref: Counter = Counter()
        for r in refs:
            max_ref |= _ngrams(r, n)  # union keeps the max count per n-gram
        matches.append(sum((_ngrams(cand, n) & max_ref).values()))  # clipped counts
        totals.append(max(len(cand) - n + 1, 0))
    return {"matches": matches, "totals": totals, "cand_len": len(cand), "ref_len": _closest_ref_length(len(cand), refs)}


def _score(s: dict, max_n: int, smoothing: str) -> float:
    if s["cand_len"] == 0:
        return 0
    log_sum = 0.0
    for i in range(max_n):
        m, t = s["matches"][i], s["totals"][i]
        if smoothing == 'add1' and i > 0:
            m, t = m + 1, t + 1
        if m == 0 or t == 0:
            return 0
        log_sum += math.log(m / t)
    c, r = s["cand_len"], s["ref_len"]
    bp = 1 if c > r else math.exp(1 - r / c)
    return bp * math.exp(log_sum / max_n)


def _options(opts: Optional[dict]) -> Tuple[int, str]:
    opts = opts or {}
    max_n = opts.get("maxN")
    max_n = 4 if max_n is None else max_n
    if not isinstance(max_n, int) or max_n < 1:
        raise ValueError("maxN must be an integer >= 1")
    return max_n, opts.get("smoothing") or 'none'


def bleu(candidate: str, references: List[str], opts: dict = None) -> float:
    max_n, smoothing = _options(opts)
    return _score(_stats(candidate, references, max_n), max_n, smoothing)


def corpus_bleu(pairs: List[dict], opts: dict = None) -> float:
    max_n, smoothing = _options(opts)
    if not pairs:
        raise ValueError("corpus is empty")
    total = {"matches": [0] * max_n, "totals": [0] * max_n, "cand_len": 0, "ref_len": 0}
    for p in pairs:
        s = _stats(p["candidate"], p["references"], max_n)
        for i in range(max_n):
            total["matches"][i] += s["matches"][i]
            total["totals"][i] += s["totals"][i]
        total["cand_len"] += s["cand_len"]
        total["ref_len"] += s["ref_len"]
    return _score(total, max_n, smoothing)
