# Approach
# L1: LRU cache on an OrderedDict: the first key is the least recently used. get()
#     moves the key to the end, set() stores a copy and evicts from the front.
# L2: entries are keyed by SHA-256(model + "\0" + text) and remember which model wrote
#     them, so switching models hides other vectors and purge_other_models() can drop them.
# L3: get_many() splits texts into found / missing (deduplicated, first-appearance order).
#     embed_many() awaits the embedder once for the missing texts only, checks the count,
#     stores the results and answers in input order. to_json()/from_json() write and
#     restore entries least-recent first, keeping the newest when capacity is smaller.
import hashlib
from collections import OrderedDict


class EmbeddingCache:
    def __init__(self, capacity: int, model: str = 'default'):
        if not isinstance(capacity, int) or isinstance(capacity, bool) or capacity < 1:
            raise ValueError("capacity must be a positive integer")
        self._capacity = capacity
        self._model = model
        self._map: "OrderedDict[str, dict]" = OrderedDict()  # key -> {'model', 'vector'}

    @staticmethod
    def key_for(text: str, model: str) -> str:
        # NUL separator so ("a", "bc") and ("ab", "c") can never hash the same input.
        return hashlib.sha256(f"{model}\0{text}".encode("utf-8")).hexdigest()

    def _key(self, text: str) -> str:
        return EmbeddingCache.key_for(text, self._model)

    @property
    def size(self) -> int:
        return len(self._map)

    @property
    def model(self) -> str:
        return self._model

    def use_model(self, model: str) -> None:
        self._model = model

    def purge_other_models(self) -> int:
        stale = [k for k, e in self._map.items() if e["model"] != self._model]
        for k in stale:
            del self._map[k]
        return len(stale)

    def has(self, text: str) -> bool:
        return self._key(text) in self._map

    def get(self, text: str) -> Optional[List[float]]:
        k = self._key(text)
        entry = self._map.get(k)
        if entry is None:
            return None
        self._map.move_to_end(k)
        return list(entry["vector"])

    def set(self, text: str, vector: List[float]) -> None:
        k = self._key(text)
        self._map.pop(k, None)
        self._map[k] = {"model": self._model, "vector": list(vector)}  # copy
        while len(self._map) > self._capacity:
            self._map.popitem(last=False)

    def get_many(self, texts: List[str]) -> dict:
        found: Dict[str, List[float]] = {}
        missing: List[str] = []
        for t in texts:
            if t in found or t in missing:
                continue
            v = self.get(t)
            if v is None:
                missing.append(t)
            else:
                found[t] = v
        return {"found": found, "missing": missing}

    async def embed_many(self, texts: List[str], embed: Callable[[List[str]], Awaitable[List[List[float]]]]) -> List[List[float]]:
        batch = self.get_many(texts)
        found, missing = batch["found"], batch["missing"]
        if missing:
            vectors = await embed(missing)
            if len(vectors) != len(missing):
                raise Exception(f"embedder returned {len(vectors)} vectors for {len(missing)} texts (length mismatch)")
            for t, v in zip(missing, vectors):
                self.set(t, v)
                found[t] = list(v)
        return [found[t] for t in texts]

    def to_json(self) -> dict:
        return {
            "version": 1,
            "model": self._model,
            "entries": [{"key": k, "model": e["model"], "vector": list(e["vector"])} for k, e in self._map.items()],
        }

    @staticmethod
    def from_json(data: dict, capacity: int) -> 'EmbeddingCache':
        version = (data or {}).get("version")
        if version != 1:
            raise Exception(f"unsupported cache version: {version}")
        cache = EmbeddingCache(capacity, data["model"])
        for e in data["entries"][-capacity:]:  # keep the most recently used
            cache._map[e["key"]] = {"model": e["model"], "vector": list(e["vector"])}
        return cache
