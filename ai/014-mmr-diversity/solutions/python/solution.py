# Approach
# L1: greedy MMR. Precompute relevance = cosine(query, emb); keep, per candidate, its max
#     cosine to anything picked so far. Each step picks the highest
#     lambda * rel - (1 - lambda) * max_sim (strict > so earlier candidates win ties).
# L2: run mmr for every lambda, measure mean relevance and mean pairwise cosine of the picks,
#     then choose within the redundancy budget (or the least redundant as a fallback).
# L3: a per-source counter skips candidates whose source already hit max_per_source.


def _is_int(x) -> bool:
    return isinstance(x, int) and not isinstance(x, bool)


def cosine(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise Exception(f"dimension mismatch: {len(a)} vs {len(b)}")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    return 0 if na == 0 or nb == 0 else dot / math.sqrt(na * nb)


def mmr(query: List[float], candidates: List[dict], opts: dict) -> List[str]:
    k = opts.get("k")
    lam = opts.get("lambda", 0.5)
    max_per_source = opts.get("maxPerSource")
    if not _is_int(k) or k < 1:
        raise ValueError("k must be a positive integer")
    if not 0 <= lam <= 1:
        raise ValueError("lambda must be in [0, 1]")
    if max_per_source is not None and (not _is_int(max_per_source) or max_per_source < 1):
        raise ValueError("maxPerSource must be a positive integer")
    seen = set()
    for c in candidates:
        if c["id"] in seen:
            raise Exception(f"duplicate candidate id: {c['id']}")
        seen.add(c["id"])

    rel = [cosine(query, c["embedding"]) for c in candidates]
    max_sim = [-math.inf] * len(candidates)
    used = [False] * len(candidates)
    per_source: Dict[str, int] = defaultdict(int)
    picked: List[str] = []

    while len(picked) < k:
        best, best_val = -1, -math.inf
        for i, c in enumerate(candidates):
            if used[i]:
                continue
            src = c.get("source")
            if max_per_source is not None and src is not None and per_source[src] >= max_per_source:
                continue
            penalty = 0 if not picked else max_sim[i]
            val = lam * rel[i] - (1 - lam) * penalty
            if val > best_val:
                best, best_val = i, val
        if best == -1:
            break  # the constraints leave nothing to pick
        used[best] = True
        chosen = candidates[best]
        picked.append(chosen["id"])
        if chosen.get("source") is not None:
            per_source[chosen["source"]] += 1
        for i, c in enumerate(candidates):
            if not used[i]:
                max_sim[i] = max(max_sim[i], cosine(c["embedding"], chosen["embedding"]))
    return picked


def redundancy(embeddings: List[List[float]]) -> float:
    pairs = list(itertools.combinations(embeddings, 2))
    if not pairs:
        return 0
    return sum(cosine(a, b) for a, b in pairs) / len(pairs)


def average_relevance(query: List[float], embeddings: List[List[float]]) -> float:
    if not embeddings:
        return 0
    return sum(cosine(query, e) for e in embeddings) / len(embeddings)


def tune_lambda(query: List[float], candidates: List[dict], opts: dict) -> dict:
    lambdas = opts["lambdas"]
    if not lambdas:
        raise ValueError("lambdas must not be empty")
    by_id = {c["id"]: c["embedding"] for c in candidates}
    results = []
    for lam in lambdas:
        ids = mmr(query, candidates, {"k": opts["k"], "lambda": lam})
        embs = [by_id[i] for i in ids]
        results.append({"lambda": lam, "ids": ids,
                        "relevance": average_relevance(query, embs),
                        "redundancy": redundancy(embs)})
    ok = [r for r in results if r["redundancy"] <= opts["maxRedundancy"]]
    if ok:  # most relevant within budget; ties to the larger lambda
        return max(ok, key=lambda r: (r["relevance"], r["lambda"]))
    return min(results, key=lambda r: (r["redundancy"], -r["lambda"]))
