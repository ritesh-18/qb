# L1: tokenize into runs of Unicode letters/marks or digits (lowercased); vocab sorted by
#     frequency then alphabetically, rare words dropped before windowing; every pair within
#     `window` positions adds 1 to both C[i][j] and C[j][i].
# L2: PPMI = max(0, log(P(w,c) / (P(w) * P_alpha(c)))), with the context counts raised to
#     alpha (< 1 smooths the context distribution).
# L3: SVD-lite: power iteration on MᵀM from a seeded mulberry32 start vector, with deflation
#     and a sign convention; word vector = U row * sqrt(sigma). Cosine for similarity and for
#     analogies (b - a + c).
import unicodedata

_MASK = 0xFFFFFFFF


def _imul(a, b):
    """Math.imul: 32-bit multiplication, kept as an unsigned 32-bit value."""
    return (a * b) & _MASK


def create_rng(seed):
    """mulberry32: a tiny seeded PRNG returning floats in [0, 1)."""
    state = int(seed) & _MASK

    def rng():
        nonlocal state
        state = (state + 0x6D2B79F5) & _MASK
        t = state
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & _MASK
        return ((t ^ (t >> 14)) & _MASK) / 4294967296

    return rng


def _char_kind(ch):
    cat = unicodedata.category(ch)[0]
    if cat in 'LM':
        return 'word'
    if cat == 'N':
        return 'number'
    return None


def tokenize(text):
    return [''.join(run) for kind, run in itertools.groupby(text.lower(), key=_char_kind) if kind]


def cosine(a, b):
    if len(a) != len(b):
        raise ValueError('vectors must have the same length')
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    return 0 if na == 0 or nb == 0 else dot / math.sqrt(na * nb)


def _norm(v):
    return math.sqrt(sum(x * x for x in v))


def _mat_vec(m, v):
    return [sum(x * y for x, y in zip(row, v)) for row in m]


def _mat_t_vec(m, u):
    out = [0.0] * (len(m[0]) if m else 0)
    for row, ui in zip(m, u):
        for j, x in enumerate(row):
            out[j] += x * ui
    return out


def _is_positive_int(n):
    return isinstance(n, (int, float)) and not isinstance(n, bool) and n >= 1 and float(n).is_integer()


def top_singular(matrix, k, opts=None):
    opts = opts or {}
    iterations = opts.get('iterations')
    iterations = 100 if iterations is None else int(iterations)
    seed = opts.get('seed')
    seed = 1 if seed is None else seed
    if not _is_positive_int(k):
        raise ValueError('k must be a positive integer')
    rng = create_rng(seed)
    m = [list(row) for row in matrix]  # deflation edits a copy
    cols = len(m[0]) if m else 0
    values, U, V = [], [], []

    for _ in range(min(int(k), len(m), cols)):
        v = [rng() - 0.5 for _ in range(cols)]
        for _ in range(iterations):
            nxt = _mat_t_vec(m, _mat_vec(m, v))  # (MᵀM)v
            n = _norm(nxt)
            if n < 1e-12:
                break
            v = [x / n for x in nxt]
        length = _norm(v) or 1
        v = [x / length for x in v]
        mv = _mat_vec(m, v)
        sigma = _norm(mv)
        if sigma < 1e-9:
            break  # what is left of the matrix is ~0
        # Sign convention for reproducibility: the largest |entry| of v is positive.
        big = max(range(cols), key=lambda i: abs(v[i]))
        sign = -1 if v[big] < 0 else 1
        v = [x * sign for x in v]
        u = [x * sign / sigma for x in mv]
        values.append(sigma)
        U.append(u)
        V.append(v)
        for i, row in enumerate(m):
            for j in range(cols):
                row[j] -= sigma * u[i] * v[j]
    return {'values': values, 'U': U, 'V': V}


def analogy(vectors, a, b, c, k=1):
    if a not in vectors or b not in vectors or c not in vectors:
        raise ValueError('unknown word in analogy')
    target = [vb - va + vc for va, vb, vc in zip(vectors[a], vectors[b], vectors[c])]
    scored = [(cosine(target, v), w) for w, v in vectors.items() if w not in (a, b, c)]
    scored.sort(key=lambda sw: (-sw[0], sw[1]))
    return [w for _, w in scored[:int(k)]]


class CooccurrenceModel:  # L1, L2, L3
    def __init__(self, vocab, counts):
        self.vocab = vocab
        self._index = {w: i for i, w in enumerate(vocab)}
        self._counts = counts
        self._vectors = None

    @staticmethod
    def from_text(text, opts):
        window = opts.get('window')
        min_count = opts.get('minCount')
        min_count = 1 if min_count is None else min_count
        if not _is_positive_int(window):
            raise ValueError('window must be a positive integer')
        window = int(window)
        tokens = tokenize(text)
        freq = Counter(tokens)
        vocab = sorted((w for w, n in freq.items() if n >= min_count), key=lambda w: (-freq[w], w))
        index = {w: i for i, w in enumerate(vocab)}
        ids = [index[t] for t in tokens if t in index]  # drop rare words first
        counts = [[0] * len(vocab) for _ in vocab]
        for i, a in enumerate(ids):
            for b in ids[i + 1:i + 1 + window]:
                counts[a][b] += 1
                counts[b][a] += 1
        return CooccurrenceModel(vocab, counts)

    def index_of(self, word):
        return self._index.get(word, -1)

    def count(self, a, b):
        i, j = self.index_of(a), self.index_of(b)
        return 0 if i < 0 or j < 0 else self._counts[i][j]

    def matrix(self):
        return [list(row) for row in self._counts]

    # L2
    def ppmi(self, opts=None):
        alpha = (opts or {}).get('alpha')
        alpha = 1 if alpha is None else alpha
        rows = [sum(r) for r in self._counts]
        total = sum(rows)
        cols = [sum(col) for col in zip(*self._counts)]
        col_pow = [x ** alpha for x in cols]  # context-distribution smoothing
        col_pow_sum = sum(col_pow)

        def weight(c, i, j):
            if c == 0:
                return 0
            pmi = math.log((c / total) / ((rows[i] / total) * (col_pow[j] / col_pow_sum)))
            return max(0, pmi)

        return [[weight(c, i, j) for j, c in enumerate(r)] for i, r in enumerate(self._counts)]

    # L3
    def embed(self, dim, opts=None):
        opts = opts or {}
        svd = top_singular(self.ppmi({'alpha': opts.get('alpha')}), dim, opts)
        values, U = svd['values'], svd['U']
        self._vectors = {w: [U[d][i] * math.sqrt(s) for d, s in enumerate(values)]
                         for i, w in enumerate(self.vocab)}

    def vector(self, word):
        if self._vectors is None:
            raise RuntimeError('call embed() first')
        if word not in self._vectors:
            raise ValueError(f'unknown word: {word}')
        return list(self._vectors[word])

    def vectors_map(self):
        if self._vectors is None:
            raise RuntimeError('call embed() first')
        return {w: list(v) for w, v in self._vectors.items()}

    def similarity(self, a, b):
        return cosine(self.vector(a), self.vector(b))

    def most_similar(self, word, k):
        v = self.vector(word)
        scored = [{'word': w, 'score': cosine(v, self.vector(w))} for w in self.vocab if w != word]
        scored.sort(key=lambda x: (-x['score'], x['word']))
        return scored[:int(k)]
