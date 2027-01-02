# Approach
# L1: SQuAD normalization: lowercase, delete punctuation/symbol characters (Unicode
#     categories P* and S*), replace whole-word articles with a space, collapse whitespace.
#     Exact match compares against every gold answer.
# L2: token F1 over the normalized tokens, counting overlap as a multiset with Counter
#     intersection; the best F1 over the gold answers wins.
# L3: score every example once, then bootstrap each group (overall first, then categories
#     alphabetically): resample indices with the injected rng, using the same draw for EM and
#     F1, sort the resampled means and read the percentile interval.
import unicodedata

ARTICLES = re.compile(r"\b(a|an|the)\b", re.ASCII)


def normalize_answer(s: str) -> str:
    s = s.lower()
    s = ''.join(ch for ch in s if unicodedata.category(ch)[0] not in 'PS')
    s = ARTICLES.sub(' ', s)
    return ' '.join(s.split())


def _golds(gold) -> List[str]:
    answers = gold if isinstance(gold, list) else [gold]
    if not answers:
        raise ValueError("at least one gold answer is required")
    return answers


def exact_match(prediction: str, gold) -> int:
    p = normalize_answer(prediction)
    return 1 if any(normalize_answer(g) == p for g in _golds(gold)) else 0


def _f1_single(prediction: str, gold: str) -> float:
    p = normalize_answer(prediction).split()
    g = normalize_answer(gold).split()
    if not p or not g:
        return 1 if len(p) == len(g) else 0
    common = sum((Counter(p) & Counter(g)).values())  # multiset overlap
    if common == 0:
        return 0
    precision = common / len(p)
    recall = common / len(g)
    return 2 * precision * recall / (precision + recall)


def f1_score(prediction: str, gold) -> float:
    return max(_f1_single(prediction, g) for g in _golds(gold))


def _summarize(em: List[int], f1: List[float], rng, resamples: int, confidence: float) -> dict:
    n = len(em)
    em_means, f1_means = [], []
    for _ in range(resamples):
        se = sf = 0
        for _ in range(n):
            j = math.floor(rng() * n)  # same resampled example for both metrics
            se += em[j]
            sf += f1[j]
        em_means.append(se / n)
        f1_means.append(sf / n)
    lo = math.floor((1 - confidence) / 2 * resamples)
    hi = resamples - 1 - lo

    def ci(xs: List[float]) -> List[float]:
        xs.sort()
        return [xs[lo], xs[hi]]

    return {
        "n": n,
        "exactMatch": sum(em) / n,
        "f1": sum(f1) / n,
        "exactMatchCI": ci(em_means),
        "f1CI": ci(f1_means),
    }


def evaluate(examples: List[dict], opts: dict) -> dict:
    resamples = opts.get("resamples")
    resamples = 1000 if resamples is None else resamples
    confidence = opts.get("confidence")
    confidence = 0.95 if confidence is None else confidence
    if not examples:
        raise ValueError("no examples")
    if not isinstance(resamples, int) or resamples < 1:
        raise ValueError("resamples must be >= 1")
    if not 0 < confidence < 1:
        raise ValueError("confidence must be in (0, 1)")

    rng = opts["rng"]
    em = [exact_match(e["prediction"], e["answers"]) for e in examples]
    f1 = [f1_score(e["prediction"], e["answers"]) for e in examples]
    overall = _summarize(em, f1, rng, resamples, confidence)

    groups: Dict[str, List[int]] = defaultdict(list)
    for i, e in enumerate(examples):
        groups[e["category"]].append(i)
    by_category = {
        cat: _summarize([em[i] for i in groups[cat]], [f1[i] for i in groups[cat]], rng, resamples, confidence)
        for cat in sorted(groups)
    }
    return {"overall": overall, "byCategory": by_category}
