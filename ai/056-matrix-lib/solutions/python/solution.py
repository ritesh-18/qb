# L1: a dense row-major matrix: element (i, j) lives at data[i * cols + j]; matmul uses
#     the i-p-j loop order so the inner loop walks both flat arrays contiguously.
# L2: NumPy-style broadcasting: two dimensions are compatible when equal or when one is 1,
#     and a size-1 dimension is read at index 0; sum/mean along an axis keep two dimensions.
# L3: erf by Abramowitz & Stegun 7.1.26, GELU exact (erf) or tanh approximation, and a
#     two-pass layer norm (mean first, then variance) to avoid catastrophic cancellation.

try:
    ShapeError  # provided by the runner
except NameError:
    class ShapeError(Exception):
        name = "ShapeError"


def _is_int(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and x == int(x)


def _broadcast_dim(x, y, a, b):
    if x == y or y == 1:
        return x
    if x == 1:
        return y
    raise ShapeError("cannot broadcast %dx%d with %dx%d" % (a.rows, a.cols, b.rows, b.cols))


class Matrix:
    def __init__(self, rows, cols, data=None):
        if not _is_int(rows) or not _is_int(cols) or rows < 1 or cols < 1:
            raise ShapeError("invalid shape %sx%s" % (rows, cols))
        rows, cols = int(rows), int(cols)
        if data is not None and len(data) != rows * cols:
            raise ShapeError("expected %d values, got %d" % (rows * cols, len(data)))
        self.rows = rows
        self.cols = cols
        self.data = [float(x) for x in data] if data is not None else [0.0] * (rows * cols)

    @staticmethod
    def from_array(arr):
        if not arr or not arr[0]:
            raise ShapeError("empty matrix")
        cols = len(arr[0])
        if any(len(r) != cols for r in arr):
            raise ShapeError("ragged rows")
        return Matrix(len(arr), cols, [x for row in arr for x in row])

    @staticmethod
    def zeros(rows, cols):
        return Matrix(rows, cols)

    @property
    def shape(self):
        return [self.rows, self.cols]

    def _check(self, i, j):
        if not _is_int(i) or not _is_int(j) or not (0 <= i < self.rows and 0 <= j < self.cols):
            raise ValueError("index (%s, %s) out of range for %dx%d" % (i, j, self.rows, self.cols))

    def get(self, i, j):
        self._check(i, j)
        return self.data[int(i) * self.cols + int(j)]

    def set(self, i, j, v):
        self._check(i, j)
        self.data[int(i) * self.cols + int(j)] = float(v)

    def to_array(self):
        c = self.cols
        return [self.data[i * c:(i + 1) * c] for i in range(self.rows)]

    # ---------- L1 ----------

    def matmul(self, other):
        if self.cols != other.rows:
            raise ShapeError("cannot matmul %dx%d by %dx%d" % (self.rows, self.cols, other.rows, other.cols))
        n, k, m = self.rows, self.cols, other.cols
        out = Matrix(n, m)
        a, b, o = self.data, other.data, out.data
        for i in range(n):
            for p in range(k):
                x = a[i * k + p]
                base = p * m
                for j in range(m):
                    o[i * m + j] += x * b[base + j]
        return out

    def transpose(self):
        out = Matrix(self.cols, self.rows)
        for i in range(self.rows):
            for j in range(self.cols):
                out.data[j * self.rows + i] = self.data[i * self.cols + j]
        return out

    # ---------- L2: broadcasting ----------

    def _zip(self, other, fn):
        b = Matrix(1, 1, [other]) if isinstance(other, (int, float)) else other
        rows = _broadcast_dim(self.rows, b.rows, self, b)
        cols = _broadcast_dim(self.cols, b.cols, self, b)
        out = Matrix(rows, cols)
        for i in range(rows):
            # A dimension of size 1 is "stretched": always read index 0 along it.
            ai = 0 if self.rows == 1 else i
            bi = 0 if b.rows == 1 else i
            for j in range(cols):
                aj = 0 if self.cols == 1 else j
                bj = 0 if b.cols == 1 else j
                out.data[i * cols + j] = fn(self.data[ai * self.cols + aj], b.data[bi * b.cols + bj])
        return out

    def add(self, other):
        return self._zip(other, lambda a, b: a + b)

    def sub(self, other):
        return self._zip(other, lambda a, b: a - b)

    def mul(self, other):
        return self._zip(other, lambda a, b: a * b)

    def div(self, other):
        return self._zip(other, lambda a, b: a / b)

    def map(self, fn):
        return Matrix(self.rows, self.cols, [fn(x) for x in self.data])

    def sum(self, axis=None):
        """axis 0 sums down the columns (1 x cols), axis 1 across rows (rows x 1), None gives a number."""
        if axis is None:
            return sum(self.data)
        out = Matrix(1, self.cols) if axis == 0 else Matrix(self.rows, 1)
        for i in range(self.rows):
            for j in range(self.cols):
                out.data[j if axis == 0 else i] += self.data[i * self.cols + j]
        return out

    def mean(self, axis=None):
        if axis is None:
            return self.sum() / len(self.data)
        return self.sum(axis).div(self.rows if axis == 0 else self.cols)


setattr(Matrix, "from", Matrix.from_array)  # `from` is a Python keyword, so attach it by name


# ---------- L3: numerics ----------

def erf(x):
    """Abramowitz & Stegun 7.1.26 (max error about 1.5e-7)."""
    sign = -1 if x < 0 else 1
    ax = abs(x)
    t = 1 / (1 + 0.3275911 * ax)
    poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
    return sign * (1 - poly * math.exp(-ax * ax))


def gelu(x, approximate="none"):
    if approximate == "tanh":
        c = math.sqrt(2 / math.pi)
        # math.tanh saturates to +-1; a hand-written (e^2u - 1)/(e^2u + 1) would overflow to NaN.
        return x.map(lambda v: 0.5 * v * (1 + math.tanh(c * (v + 0.044715 * v * v * v))))
    return x.map(lambda v: 0.5 * v * (1 + erf(v / math.sqrt(2))))


def layer_norm(x, gamma, beta, eps=1e-5):
    n = x.cols
    if len(gamma) != n or len(beta) != n:
        raise ShapeError("gamma and beta must have length %d" % n)
    out = Matrix(x.rows, n)
    for i in range(x.rows):
        row = x.data[i * n:(i + 1) * n]
        mean = sum(row) / n
        # Two passes: subtract the mean first. E[x^2] - E[x]^2 cancels catastrophically for large values.
        variance = sum((v - mean) ** 2 for v in row) / n
        inv = 1 / math.sqrt(variance + eps)
        for j, v in enumerate(row):
            out.data[i * n + j] = (v - mean) * inv * gamma[j] + beta[j]
    return out
