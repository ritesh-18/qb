# L1: normalise (lowercase, collapse whitespace), slide a k-code-point window into a set;
#     Jaccard = |A & B| / |A | B|, two empty sets count as identical.
# L2: MinHash: hash each shingle once with FNV-1a (32-bit, over UTF-16 code units), then derive
#     num_hashes hashes by XOR-ing per-slot salts (mulberry32 PRNG) and mixing with the Murmur3
#     finalizer; keep the minimum per slot. Estimate = fraction of equal slots.
# L3: LSH banding: split the signature into `bands` bands of `rows` rows, bucket ids by band key;
#     candidates = union of matching buckets. threshold ~ (1/b)^(1/r); P(s) = 1 - (1 - s^r)^b.

M32 = 0xFFFFFFFF
EMPTY_SLOT = M32


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def _imul(a: int, b: int) -> int:
    return (a * b) & M32


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def shingles(text: str, k: float = 3) -> Set[str]:  # L1, L2, L3
    if not _is_int(k) or k < 1:
        raise ValueError("k must be a positive integer")
    k = int(k)
    chars = _normalize(text)  # Python strings index by code point, so emoji are one char
    if not chars:
        return set()
    if len(chars) < k:
        return {chars}
    return {chars[i:i + k] for i in range(len(chars) - k + 1)}


def jaccard(a: Set[str], b: Set[str]) -> float:  # L1, L2
    if not a and not b:
        return 1
    inter = len(a & b)
    return inter / (len(a) + len(b) - inter)


def _fnv1a32(s: str) -> int:
    h = 0x811C9DC5
    units = s.encode("utf-16-le")
    for i in range(0, len(units), 2):
        h ^= units[i] | (units[i + 1] << 8)
        h = _imul(h, 0x01000193)
    return h


def _fmix32(h: int) -> int:
    h ^= h >> 16
    h = _imul(h, 0x85EBCA6B)
    h ^= h >> 13
    h = _imul(h, 0xC2B2AE35)
    h ^= h >> 16
    return h


def _mulberry32(seed: int):
    state = seed & M32

    def next_float() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & M32
        t = state
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return next_float


class MinHasher:  # L2, L3
    def __init__(self, num_hashes: int, seed: int = 1):
        if not _is_int(num_hashes) or num_hashes < 1:
            raise ValueError("numHashes must be a positive integer")
        self.numHashes = int(num_hashes)
        self.seed = int(seed)
        rng = _mulberry32(self.seed)
        self._salts = [int(rng() * 4294967296) & M32 for _ in range(self.numHashes)]

    def signature(self, set: Set[str]) -> List[int]:
        sig = [EMPTY_SLOT] * self.numHashes
        for item in set:
            base = _fnv1a32(item)
            for i, salt in enumerate(self._salts):
                h = _fmix32(base ^ salt)
                if h < sig[i]:
                    sig[i] = h
        return sig

    @staticmethod
    def estimate(a: List[int], b: List[int]) -> float:
        if len(a) != len(b) or not a:
            raise ValueError("signatures must have the same non-zero length")
        return sum(1 for x, y in zip(a, b) if x == y) / len(a)


class LSHIndex:  # L3
    def __init__(self, opts: dict):
        bands, rows = opts.get("bands"), opts.get("rows")
        if not _is_int(bands) or bands < 1 or not _is_int(rows) or rows < 1:
            raise ValueError("bands and rows must be positive integers")
        self.bands = int(bands)
        self.rows = int(rows)
        self._buckets = defaultdict(set)
        self._ids = set()

    @property
    def size(self) -> int:
        return len(self._ids)

    def _band_keys(self, signature: List[int]) -> List[tuple]:
        r = self.rows
        if len(signature) != self.bands * r:
            raise ValueError(f"signature length must be bands * rows = {self.bands * r}")
        # band index in the key so equal rows in different bands don't collide
        return [(b, tuple(int(v) for v in signature[b * r:(b + 1) * r])) for b in range(self.bands)]

    def add(self, id: str, signature: List[int]) -> None:
        if id in self._ids:
            raise ValueError(f"duplicate id: {id}")
        keys = self._band_keys(signature)
        self._ids.add(id)
        for key in keys:
            self._buckets[key].add(id)

    def candidates(self, signature: List[int], exclude_id: str = None) -> List[str]:
        out = set()
        for key in self._band_keys(signature):
            out |= self._buckets.get(key, set())
        out.discard(exclude_id)
        return sorted(out)

    @staticmethod
    def threshold(bands: int, rows: int) -> float:
        return (1 / bands) ** (1 / rows)

    @staticmethod
    def probability(s: float, bands: int, rows: int) -> float:
        return 1 - (1 - s ** rows) ** bands

    @staticmethod
    def choose_bands_rows(num_hashes: int, target: float) -> dict:
        if not _is_int(num_hashes) or num_hashes < 1:
            raise ValueError("numHashes must be a positive integer")
        if not 0 < target < 1:
            raise ValueError("target must be between 0 and 1")
        n = int(num_hashes)
        best, best_err = {"bands": n, "rows": 1}, math.inf
        for rows in range(1, n + 1):
            if n % rows:
                continue
            bands = n // rows
            err = abs(LSHIndex.threshold(bands, rows) - target)
            if err < best_err - 1e-12:
                best, best_err = {"bands": bands, "rows": rows}, err
        return best


def find_near_duplicates(docs: Dict[str, str], opts: dict) -> List[Tuple[str, str, float]]:  # L3
    hasher = MinHasher(opts["numHashes"], opts.get("seed", 1))
    index = LSHIndex({"bands": opts["bands"], "rows": opts["rows"]})
    k = opts.get("k", 3)
    sigs = {}
    for doc_id in sorted(docs):
        sigs[doc_id] = hasher.signature(shingles(docs[doc_id], k))
        index.add(doc_id, sigs[doc_id])
    pairs = []
    for doc_id, sig in sigs.items():
        for other in index.candidates(sig, doc_id):
            if other <= doc_id:
                continue  # each pair once, ordered
            sim = MinHasher.estimate(sig, sigs[other])
            if sim >= opts["minSimilarity"]:
                pairs.append([doc_id, other, sim])
    return sorted(pairs, key=lambda p: (p[0], p[1]))
