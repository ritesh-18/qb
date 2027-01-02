# L1: FNV-1a 64-bit over UTF-8 bytes; tokens = lowercase runs of letters/marks/digits;
#     simhash = per-bit vote: each distinct token adds +count where its hash bit is 1, -count
#     where it is 0; output bit i is set when the vote is positive.
# L2: Hamming distance = popcount(a ^ b); near-duplicate when distance <= max_distance.
# L3: pigeonhole index: split the 64 bits into blocks > max_distance contiguous ranges; any hash
#     within max_distance matches at least one block exactly, so look up each block's bucket and
#     verify candidates with the real distance.

import unicodedata

MASK64 = (1 << 64) - 1
FNV_OFFSET = 0xCBF29CE484222325
FNV_PRIME = 0x100000001B3


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def fnv1a64(s: str) -> int:  # L1
    h = FNV_OFFSET
    for byte in s.encode("utf-8"):
        h = ((h ^ byte) * FNV_PRIME) & MASK64
    return h


def _is_word_char(ch: str) -> bool:
    return unicodedata.category(ch)[0] in "LMN"


def tokenize(text: str) -> List[str]:  # L1
    tokens, current = [], []
    for ch in text.lower():
        if _is_word_char(ch):
            current.append(ch)
        elif current:
            tokens.append("".join(current))
            current = []
    if current:
        tokens.append("".join(current))
    return tokens


def simhash(text: str) -> int:  # L1, L2, L3
    counts = Counter(tokenize(text))
    if not counts:
        return 0
    votes = [0] * 64
    for token, weight in counts.items():
        h = fnv1a64(token)
        for i in range(64):
            votes[i] += weight if (h >> i) & 1 else -weight
    return sum(1 << i for i, v in enumerate(votes) if v > 0)


def _check64(x: int) -> None:
    if not 0 <= x <= MASK64:
        raise ValueError("hash must be an unsigned 64-bit integer")


def hamming_distance(a: int, b: int) -> int:  # L2
    _check64(a)
    _check64(b)
    return bin(a ^ b).count("1")


def is_near_duplicate(a: int, b: int, max_distance: int = 3) -> bool:  # L2
    return hamming_distance(a, b) <= max_distance


class SimHashIndex:  # L3
    def __init__(self, max_distance: int = 3, blocks: int = None):
        if blocks is None:
            blocks = max_distance + 1
        if not _is_int(max_distance) or not 0 <= max_distance <= 63:
            raise ValueError("maxDistance must be an integer in 0..63")
        if not _is_int(blocks) or blocks <= max_distance or blocks > 64:
            raise ValueError("blocks must be an integer in (maxDistance, 64]")
        self.maxDistance = int(max_distance)
        self.blocks = int(blocks)
        # Contiguous bit ranges; the first (64 % blocks) ranges get one extra bit.
        base, extra = divmod(64, self.blocks)
        self._ranges = []
        shift = 0
        for i in range(self.blocks):
            width = base + (1 if i < extra else 0)
            self._ranges.append((shift, (1 << width) - 1))
            shift += width
        self._tables = [defaultdict(set) for _ in range(self.blocks)]
        self._hashes = {}
        self._last_candidates = 0

    @property
    def size(self) -> int:
        return len(self._hashes)

    @property
    def last_query_candidates(self) -> int:
        """Distinct candidates whose distance was computed by the last query."""
        return self._last_candidates

    def _block_values(self, h: int) -> List[int]:
        return [(h >> shift) & mask for shift, mask in self._ranges]

    def add(self, id: str, hash: int) -> None:
        _check64(hash)
        if id in self._hashes:
            raise ValueError(f"duplicate id: {id}")
        self._hashes[id] = hash
        for table, value in zip(self._tables, self._block_values(hash)):
            table[value].add(id)

    def query(self, hash: int) -> List[dict]:
        _check64(hash)
        candidates = set()
        for table, value in zip(self._tables, self._block_values(hash)):
            candidates |= table.get(value, set())
        self._last_candidates = len(candidates)
        out = []
        for cid in candidates:
            distance = hamming_distance(hash, self._hashes[cid])
            if distance <= self.maxDistance:
                out.append({"id": cid, "distance": distance})
        return sorted(out, key=lambda m: (m["distance"], m["id"]))
