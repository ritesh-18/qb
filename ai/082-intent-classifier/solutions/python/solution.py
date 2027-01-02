# L1: cosine similarity; nearest-centroid classifier keeping a running sum and count
#     per intent, so each centroid is sum / n and adding an example is O(d).
# L2: scores sorted by score desc, ties by intent name; below the threshold -> UNKNOWN.
# L3: margin = top score - runner-up; margin sampling picks the k least certain
#     unseen, unlabeled texts (stable sort keeps input order on ties).

UNKNOWN = "unknown"


def cosine(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise ValueError(f"dimension mismatch: {len(a)} vs {len(b)}")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    if na == 0 or nb == 0:
        return 0  # a zero vector has no direction
    return dot / math.sqrt(na * nb)


class IntentClassifier:
    def __init__(self, opts: dict):
        self._embed = opts["embed"]
        self._threshold = opts.get("threshold")
        self._sums: Dict[str, dict] = {}  # intent -> {"sum": [...], "n": int}
        self._labeled = set()
        self._dim: Optional[int] = None

    def add_example(self, intent: str, text: str) -> None:
        name = intent.strip()
        if not name:
            raise Exception("intent must be a non-empty string")
        if name == UNKNOWN:
            raise Exception(f'"{UNKNOWN}" is a reserved intent name')
        v = list(self._embed(text))
        if self._dim is not None and len(v) != self._dim:
            raise ValueError(f"dimension mismatch: expected {self._dim}, got {len(v)}")
        self._dim = len(v)
        entry = self._sums.setdefault(name, {"sum": [0] * len(v), "n": 0})
        entry["sum"] = [s + x for s, x in zip(entry["sum"], v)]
        entry["n"] += 1
        self._labeled.add(text)

    def intents(self) -> List[str]:
        return sorted(self._sums)

    def centroid(self, intent: str) -> Optional[List[float]]:
        e = self._sums.get(intent)
        return [x / e["n"] for x in e["sum"]] if e else None

    def scores(self, text: str) -> List[dict]:
        if not self._sums:
            raise Exception("no intents: add examples first")
        q = list(self._embed(text))
        out = [{"intent": name, "score": cosine(q, self.centroid(name))} for name in self._sums]
        out.sort(key=lambda p: (-p["score"], p["intent"]))
        return out

    def classify(self, text: str) -> dict:
        best = self.scores(text)[0]
        if self._threshold is not None and best["score"] < self._threshold:
            return {"intent": UNKNOWN, "score": best["score"]}
        return best

    def margin(self, text: str) -> float:
        if len(self._sums) < 2:
            raise Exception("margin needs at least two intents")
        a, b = self.scores(text)[:2]
        return a["score"] - b["score"]

    def pick_uncertain(self, texts: List[str], k: int) -> List[str]:
        if k != int(k) or k < 0:
            raise ValueError("k must be a non-negative integer")
        if len(self._sums) < 2:
            raise Exception("pickUncertain needs at least two intents")
        seen = set()
        candidates = []
        for t in texts:
            if t in seen or t in self._labeled:
                continue
            seen.add(t)
            candidates.append((self.margin(t), t))
        candidates.sort(key=lambda c: c[0])  # stable: ties keep input order
        return [t for _, t in candidates[: int(k)]]
