# Approach
# L1: exact cache in a dict keyed by (model, normalized prompt); normalization is
#     trim + collapse whitespace + lowercase.
# L2: each entry also stores the embedding of its normalized prompt. On an exact miss,
#     embed the query once, scan entries of the same model and keep the most similar one
#     (strict ">" so the oldest wins ties); accept it when similarity >= threshold.
# L3: entries carry created_at from the injected clock and are dropped once
#     now - created_at >= ttl_ms. set() refuses errors, blank answers and refusals.
#     Counters for exact hits, semantic hits, misses and rejections feed stats().
import time

REFUSAL = re.compile(r"^\s*(i'm sorry|i am sorry|i cannot|i can't|i can not|as an ai)\b", re.IGNORECASE)


def normalize_prompt(prompt: str) -> str:
    return " ".join(prompt.split()).lower()


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise ValueError(f"dimension mismatch: {len(a)} vs {len(b)}")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    if na == 0 or nb == 0:
        return 0
    return dot / math.sqrt(na * nb)


class SemanticCache:
    def __init__(self, opts: dict = None):
        opts = opts or {}
        self._embed = opts.get("embed")
        self._threshold = opts.get("threshold")
        if self._threshold is None:
            self._threshold = 0.9
        if not -1 <= self._threshold <= 1:
            raise ValueError("threshold must be in [-1, 1]")
        self._ttl_ms = opts.get("ttlMs")
        if self._ttl_ms is None:
            self._ttl_ms = math.inf
        if self._ttl_ms <= 0:
            raise ValueError("ttlMs must be > 0")
        self._now = opts.get("now") or (lambda: time.time() * 1000)
        self._entries: Dict[Tuple[str, str], dict] = {}
        self._exact_hits = 0
        self._semantic_hits = 0
        self._misses = 0
        self._rejected = 0

    def _expired(self, entry: dict) -> bool:
        return self._now() - entry["created_at"] >= self._ttl_ms

    @property
    def size(self) -> int:
        for key in [k for k, e in self._entries.items() if self._expired(e)]:
            del self._entries[key]
        return len(self._entries)

    def get(self, prompt: str, model: str) -> Optional[str]:
        hit = self.lookup(prompt, model)
        return hit["response"] if hit else None

    def set(self, prompt: str, model: str, response: str, meta: dict = None) -> bool:
        if (meta or {}).get("error") or not response.strip() or REFUSAL.match(response):
            self._rejected += 1
            return False
        normalized = normalize_prompt(prompt)
        self._entries[(model, normalized)] = {
            "model": model,
            "response": response,
            "vector": self._embed(normalized) if self._embed else None,
            "created_at": self._now(),
        }
        return True

    def lookup(self, prompt: str, model: str) -> Optional[dict]:
        normalized = normalize_prompt(prompt)
        key = (model, normalized)
        exact = self._entries.get(key)
        if exact is not None:
            if self._expired(exact):
                del self._entries[key]
            else:
                self._exact_hits += 1
                return {"response": exact["response"], "kind": "exact", "similarity": 1}

        if self._embed:
            query = self._embed(normalized)
            best, best_sim = None, -math.inf
            for k, e in list(self._entries.items()):
                if self._expired(e):
                    del self._entries[k]
                    continue
                if e["model"] != model or e["vector"] is None:
                    continue
                sim = cosine_similarity(query, e["vector"])
                if sim > best_sim:  # strict: the entry stored first wins ties
                    best, best_sim = e, sim
            if best is not None and best_sim >= self._threshold:
                self._semantic_hits += 1
                return {"response": best["response"], "kind": "semantic", "similarity": best_sim}

        self._misses += 1
        return None

    def stats(self) -> dict:
        hits = self._exact_hits + self._semantic_hits
        total = hits + self._misses
        return {
            "hits": hits,
            "exactHits": self._exact_hits,
            "semanticHits": self._semantic_hits,
            "misses": self._misses,
            "rejected": self._rejected,
            "hitRate": hits / total if total else 0,
        }
