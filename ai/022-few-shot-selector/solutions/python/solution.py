# Approach
# L1: embed every example once in the constructor; per query, score by cosine similarity and
#     stable-sort best first (ties keep insertion order).
# L2: walk the ranked list and greedily add each example whose formatted cost still fits the
#     remaining budget, skipping the ones that don't, until k are chosen.
# L3: maximal marginal relevance: each round pick the candidate with the highest
#     lambda * sim(query, c) - (1 - lambda) * max sim(c, chosen), honouring label caps and budget.


def cosine(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise ValueError("vector length mismatch")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    if na == 0 or nb == 0:
        return 0  # a zero vector is similar to nothing
    return dot / math.sqrt(na * nb)


def format_example(e: dict) -> str:
    return f"Input: {e['input']}\nOutput: {e['output']}"


def _check_k(k) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 0:
        raise ValueError("k must be a non-negative integer")


class FewShotSelector:
    def __init__(self, examples: List[dict], embed: Callable[[str], List[float]]):
        seen = set()
        for e in examples:
            if e["id"] in seen:
                raise Exception(f"duplicate example id: {e['id']}")
            seen.add(e["id"])
        self._embed = embed
        self._items = [(e, embed(e["input"])) for e in examples]

    @property
    def size(self) -> int:
        return len(self._items)

    def _ranked(self, query: str) -> List[Tuple[dict, List[float], float]]:
        """(example, vector, similarity), best first; sorted() is stable so ties keep order."""
        q = self._embed(query)
        scored = [(e, v, cosine(q, v)) for e, v in self._items]
        return sorted(scored, key=lambda s: -s[2])

    def select(self, query: str, k: int) -> List[dict]:
        _check_k(k)
        if k == 0:
            return []
        return [e for e, _, _ in self._ranked(query)[: int(k)]]

    def select_within_budget(self, query: str, opts: dict) -> List[dict]:
        k = opts["k"]
        _check_k(k)
        if opts["maxTokens"] < 0:
            raise ValueError("maxTokens must be >= 0")
        count = opts["countTokens"]
        left = opts["maxTokens"]
        out = []
        for e, _, _ in self._ranked(query):
            if len(out) == k:
                break
            cost = count(format_example(e))
            if cost > left:
                continue  # a shorter, less similar example may still fit
            out.append(e)
            left -= cost
        return out

    def select_diverse(self, query: str, opts: dict) -> List[dict]:
        k = opts["k"]
        _check_k(k)
        lam = opts.get("lambda")
        lam = 0.5 if lam is None else lam
        if not 0 <= lam <= 1:
            raise ValueError("lambda must be in [0, 1]")
        max_per_label = opts.get("maxPerLabel")
        max_per_label = math.inf if max_per_label is None else max_per_label
        count = opts.get("countTokens")
        max_tokens = opts.get("maxTokens")
        if max_tokens is not None and count is None:
            raise Exception("countTokens is required with maxTokens")
        left = math.inf if max_tokens is None else max_tokens

        pool = self._ranked(query)
        chosen: List[Tuple[dict, List[float], float]] = []
        per_label: Counter = Counter()
        while len(chosen) < k:
            best, best_score = None, -math.inf
            for c in pool:
                e, vec, sim = c
                if per_label[e.get("label") or ""] >= max_per_label:
                    continue
                if count is not None and count(format_example(e)) > left:
                    continue
                redundancy = max((cosine(vec, p[1]) for p in chosen), default=0)
                score = lam * sim - (1 - lam) * redundancy
                if score > best_score:  # strict '>' keeps the earlier candidate on ties
                    best, best_score = c, score
            if best is None:
                break
            chosen.append(best)
            pool.remove(best)
            per_label[best[0].get("label") or ""] += 1
            if count is not None:
                left -= count(format_example(best[0]))
        return [c[0] for c in chosen]
