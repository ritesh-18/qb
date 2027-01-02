# Approach
# L1: normalize relevance to {id: grade} (a list means grade 1), de-duplicate the results
#     keeping first positions, then count relevant ids in the top k. Precision divides by k.
# L2: reciprocal rank scans the de-duplicated list up to k. nDCG sums (2^grade - 1) /
#     log2(i + 2) over the top k and divides by the same sum over the best k grades.
# L3: await the retriever once per query that has a relevant doc (others are skipped), score
#     all four metrics and average. compare_systems pairs queries by id, buckets deltas into
#     wins / losses / ties with an epsilon and sorts the diffs worst regression first.


def _grades(rel) -> Dict[str, float]:
    if isinstance(rel, (list, tuple)):
        return {doc_id: 1 for doc_id in rel}
    return dict(rel)


def _relevant_set(rel) -> set:
    return {doc_id for doc_id, g in _grades(rel).items() if g > 0}


def _check_k(k) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or not float(k).is_integer() or k < 1:
        raise ValueError("k must be an integer >= 1")


def _dedupe(retrieved: List[str]) -> List[str]:
    return list(dict.fromkeys(retrieved))  # a document counts only at its first position


def _top_k(retrieved: List[str], k) -> List[str]:
    return _dedupe(retrieved)[:int(k)]


def recall_at_k(retrieved: List[str], relevant, k: int) -> float:
    _check_k(k)
    rel = _relevant_set(relevant)
    if not rel:
        return 0
    return sum(doc in rel for doc in _top_k(retrieved, k)) / len(rel)


def precision_at_k(retrieved: List[str], relevant, k: int) -> float:
    _check_k(k)
    rel = _relevant_set(relevant)
    # Divide by k, not by the number returned: returning fewer results is not a free pass.
    return sum(doc in rel for doc in _top_k(retrieved, k)) / k


def reciprocal_rank(retrieved: List[str], relevant, k: float = math.inf) -> float:
    rel = _relevant_set(relevant)
    for i, doc in enumerate(_dedupe(retrieved)):
        if i >= k:
            break
        if doc in rel:
            return 1 / (i + 1)
    return 0


def _dcg(grades: List[float]) -> float:
    return sum((2 ** g - 1) / math.log2(i + 2) for i, g in enumerate(grades))


def ndcg_at_k(retrieved: List[str], relevant, k: int) -> float:
    _check_k(k)
    g = _grades(relevant)
    dcg = _dcg([g.get(doc, 0) for doc in _top_k(retrieved, k)])
    idcg = _dcg(sorted((x for x in g.values() if x > 0), reverse=True)[:int(k)])
    return 0 if idcg == 0 else dcg / idcg


METRICS = ('recall', 'precision', 'rr', 'ndcg')


async def evaluate_retriever(dataset: List[dict], retrieve: Callable[[str], Awaitable[List[str]]], k: int) -> dict:
    _check_k(k)
    per_query, skipped = [], []
    for q in dataset:
        if not _relevant_set(q["relevant"]):
            skipped.append(q["id"])  # no relevant docs: every metric would be 0 or undefined
            continue
        got = await retrieve(q["query"])
        per_query.append({
            "id": q["id"],
            "recall": recall_at_k(got, q["relevant"], k),
            "precision": precision_at_k(got, q["relevant"], k),
            "rr": reciprocal_rank(got, q["relevant"], k),
            "ndcg": ndcg_at_k(got, q["relevant"], k),
        })
    mean = {m: (sum(r[m] for r in per_query) / len(per_query) if per_query else 0) for m in METRICS}
    return {"k": k, "perQuery": per_query, "mean": mean, "skipped": skipped}


def compare_systems(a: dict, b: dict, metric: str, epsilon: float = 1e-9) -> dict:
    b_by_id = {r["id"]: r for r in b["perQuery"]}
    if len(a["perQuery"]) != len(b["perQuery"]) or any(r["id"] not in b_by_id for r in a["perQuery"]):
        raise Exception("query sets mismatch: both results must cover the same query ids")
    diffs = []
    for ra in a["perQuery"]:
        va, vb = ra[metric], b_by_id[ra["id"]][metric]
        diffs.append({"id": ra["id"], "a": va, "b": vb, "delta": vb - va})
    wins = [d["id"] for d in diffs if d["delta"] > epsilon]
    losses = [d["id"] for d in diffs if d["delta"] < -epsilon]
    ties = [d["id"] for d in diffs if abs(d["delta"]) <= epsilon]
    mean_delta = sum(d["delta"] for d in diffs) / len(diffs) if diffs else 0
    diffs.sort(key=lambda d: (d["delta"], d["id"]))  # worst regressions first
    return {"metric": metric, "wins": wins, "losses": losses, "ties": ties, "meanDelta": mean_delta, "diffs": diffs}
