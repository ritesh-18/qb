# Approach
# L1: plain loops for dot and norm; cosine is 0 when either vector is all zeros.
# L2: rows are stored normalized in one flat float32 array ('f') that doubles when full,
#     so search is a dot product per row. heapq.nlargest keeps a size-k heap keyed on
#     (score, -index), which gives "higher score first, lower index on ties".
# L3: symmetric int8 quantization (scale = max|x| / 127, round half up like Math.round),
#     per-row scales, and an asymmetric float-query x int8-row search.
import operator
from array import array


def _same_length(a, b) -> None:
    if len(a) != len(b):
        raise ValueError(f'length mismatch: {len(a)} vs {len(b)}')


def dot(a: List[float], b: List[float]) -> float:  # L1
    _same_length(a, b)
    return sum(map(operator.mul, a, b))


def norm(a: List[float]) -> float:  # L1
    return math.sqrt(sum(x * x for x in a))


def cosine(a: List[float], b: List[float]) -> float:  # L1
    _same_length(a, b)
    na, nb = norm(a), norm(b)
    if na == 0 or nb == 0:
        return 0
    return dot(a, b) / (na * nb)


def normalize(a: List[float]) -> List[float]:  # L1
    n = norm(a)
    return [0 if n == 0 else x / n for x in a]


def _unit_f32(v) -> array:
    """Unit-length float32 copy of v (all zeros stays all zeros)."""
    n = norm(v)
    return array('f', (x / n for x in v) if n > 0 else [0.0] * len(v))


def _top_k(scores, k: int) -> List[dict]:
    """scores: iterable of (index, score). Keeps the best k with a heap."""
    if k <= 0:
        return []
    best = heapq.nlargest(k, scores, key=lambda h: (h[1], -h[0]))
    return [{'index': i, 'score': s} for i, s in best]


def _check_dim(dim) -> None:
    if not isinstance(dim, int) or isinstance(dim, bool) or dim < 1:
        raise ValueError('dim must be a positive integer')


class VectorMatrix:  # L2
    def __init__(self, dim: int, capacity: int = 16):
        _check_dim(dim)
        self.dim = dim
        self._data = array('f', bytes(4 * dim * max(1, capacity)))
        self._rows = 0

    @property
    def size(self) -> int:
        return self._rows

    def add(self, v: List[float]) -> int:
        if len(v) != self.dim:
            raise ValueError(f'expected dim {self.dim}, got {len(v)}')
        if (self._rows + 1) * self.dim > len(self._data):
            self._data.extend(array('f', bytes(4 * len(self._data))))  # double: amortized O(1)
        off = self._rows * self.dim
        self._data[off:off + self.dim] = _unit_f32(v)
        self._rows += 1
        return self._rows - 1

    def row(self, i: int) -> List[float]:
        if not isinstance(i, int) or not 0 <= i < self._rows:
            raise ValueError(f'row {i} out of range')
        return self._data[i * self.dim:(i + 1) * self.dim]

    def top_k(self, query: List[float], k: int) -> List[dict]:
        if len(query) != self.dim:
            raise ValueError(f'expected dim {self.dim}, got {len(query)}')
        q, d, data = _unit_f32(query), self.dim, self._data
        scores = ((r, sum(map(operator.mul, data[r * d:(r + 1) * d], q))) for r in range(self._rows))
        return _top_k(scores, min(k, self._rows))

    def top_kbatch(self, queries: List[List[float]], k: int) -> List[List[dict]]:
        return [self.top_k(q, k) for q in queries]

    def bytes(self) -> int:
        return self._rows * self.dim * 4


def quantize_int8(v: List[float]) -> dict:  # L3
    max_abs = max((abs(x) for x in v), default=0)
    scale = max_abs / 127
    data = array('b', [0] * len(v))
    if scale > 0:
        for i, x in enumerate(v):
            data[i] = max(-127, min(127, math.floor(x / scale + 0.5)))  # round half up
    return {'data': data, 'scale': scale}


def dequantize(q: dict) -> List[float]:  # L3
    return array('f', (x * q['scale'] for x in q['data']))


class Int8Matrix:  # L3
    def __init__(self, dim: int):
        _check_dim(dim)
        self.dim = dim
        self._rows: List[array] = []
        self._scales: List[float] = []

    @property
    def size(self) -> int:
        return len(self._rows)

    def add(self, v: List[float]) -> int:
        if len(v) != self.dim:
            raise ValueError(f'expected dim {self.dim}, got {len(v)}')
        q = quantize_int8(_unit_f32(v))  # normalize first, then quantize
        self._rows.append(q['data'])
        self._scales.append(q['scale'])
        return len(self._rows) - 1

    def top_k(self, query: List[float], k: int) -> List[dict]:
        if len(query) != self.dim:
            raise ValueError(f'expected dim {self.dim}, got {len(query)}')
        q = _unit_f32(query)
        scores = ((r, sum(map(operator.mul, row, q)) * self._scales[r]) for r, row in enumerate(self._rows))
        return _top_k(scores, min(k, self.size))

    def bytes(self) -> int:
        return self.size * (self.dim + 4)  # 1 byte per value + a 4-byte scale per row


def recall_at_k(truth: List[List[int]], approx: List[List[int]]) -> float:  # L3
    if len(truth) != len(approx):
        raise ValueError('truth and approx must have the same length')
    if not truth:
        return 1
    total = 0.0
    for t, a in zip(truth, approx):
        found = set(a)
        total += 1 if not t else sum(x in found for x in t) / len(t)
    return total / len(truth)
