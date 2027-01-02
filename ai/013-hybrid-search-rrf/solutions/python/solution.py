# Approach
# L1: reciprocal rank fusion: every id adds 1 / (k + rank) per list, counting only its first
#     position in each list; sort by score desc, then id.
# L2: per list, keep each id's max score, min-max normalise, then sum weight * score per id.
# L3: fuse with RRF, keep the best chunk of each document, then greedy MMR: pick the candidate
#     maximising lambda * rel - (1 - lambda) * max cosine to the picks (rel = normalised RRF).


def _sorted_hits(scores: Dict[str, float]) -> List[dict]:
    return sorted(({"id": i, "score": s} for i, s in scores.items()),
                  key=lambda r: (-r["score"], r["id"]))


def _is_number(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def rrf(lists: List[List[str]], k: int = 60) -> List[dict]:
    if not _is_number(k) or not math.isfinite(k) or k < 0:
        raise ValueError("k must be a finite number >= 0")
    scores: Dict[str, float] = defaultdict(float)
    for lst in lists:
        seen = set()
        for rank, doc_id in enumerate(lst, start=1):
            if doc_id in seen:
                continue  # only the first position in a list counts
            seen.add(doc_id)
            scores[doc_id] += 1 / (k + rank)
    return _sorted_hits(scores)


def min_max_normalize(results: List[dict]) -> List[dict]:
    if not results:
        return []
    lo = min(r["score"] for r in results)
    hi = max(r["score"] for r in results)
    span = hi - lo
    return [{"id": r["id"], "score": 1 if span == 0 else (r["score"] - lo) / span} for r in results]


def weighted_fusion(lists: List[dict]) -> List[dict]:
    total: Dict[str, float] = defaultdict(float)
    for entry in lists:
        weight = entry["weight"]
        if not _is_number(weight) or not math.isfinite(weight) or weight < 0:
            raise ValueError("weights must be >= 0")
        best: Dict[str, float] = {}
        for r in entry["results"]:
            best[r["id"]] = max(best.get(r["id"], -math.inf), r["score"])
        deduped = [{"id": i, "score": s} for i, s in best.items()]
        for r in min_max_normalize(deduped):
            total[r["id"]] += weight * r["score"]
    return _sorted_hits(total)


def cosine(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise Exception("embedding dimension mismatch")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    return 0 if na == 0 or nb == 0 else dot / math.sqrt(na * nb)


def fuse_and_diversify(opts: dict) -> List[dict]:
    lists, chunks, k = opts["lists"], opts["chunks"], opts["k"]
    lam = opts.get("lambda", 0.7)
    rrf_k = opts.get("rrfK", 60)
    if not isinstance(k, int) or isinstance(k, bool) or k < 1:
        raise ValueError("k must be a positive integer")
    if not 0 <= lam <= 1:
        raise ValueError("lambda must be in [0, 1]")

    fused = rrf(lists, rrf_k)
    for r in fused:
        if r["id"] not in chunks:
            raise Exception(f"unknown chunk: {r['id']}")

    # Dedupe by document: fused is sorted, so the first chunk seen per doc is its best.
    seen_docs = set()
    pool = []
    for r in fused:
        doc_id = chunks[r["id"]]["docId"]
        if doc_id not in seen_docs:
            seen_docs.add(doc_id)
            pool.append({"id": r["id"], "docId": doc_id, "score": r["score"]})

    rel = [r["score"] for r in min_max_normalize(pool)]
    max_sim = [-math.inf] * len(pool)
    picked, used = [], set()
    while len(picked) < k and len(used) < len(pool):
        best, best_val = -1, -math.inf
        for i in range(len(pool)):
            if i in used:
                continue
            penalty = 0 if not picked else max_sim[i]
            val = lam * rel[i] - (1 - lam) * penalty
            if val > best_val:  # strict: ties keep the earlier (better fused) candidate
                best, best_val = i, val
        used.add(best)
        chosen = pool[best]
        picked.append(chosen)
        emb = chunks[chosen["id"]]["embedding"]
        for i in range(len(pool)):
            if i not in used:
                max_sim[i] = max(max_sim[i], cosine(chunks[pool[i]["id"]]["embedding"], emb))
    return picked
