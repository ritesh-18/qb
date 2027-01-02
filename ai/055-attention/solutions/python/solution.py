# L1: matmul in i-p-j loop order, transpose, stable row softmax; attention is
#     softmax(Q K^T / sqrt(d)) V, returning both the output and the weights.
# L2: masks set blocked scores to -inf before softmax (a fully masked row becomes zeros);
#     the causal mask lets query i see key j when j <= i + (nk - nq).
# L3: multi-head attention projects X, splits the columns into heads, runs attention per
#     head, concatenates the head outputs and applies Wo.


def _shape(m, name):
    """[rows, cols] of a non-empty rectangular matrix."""
    if not m or not m[0]:
        raise ValueError("%s is empty" % name)
    cols = len(m[0])
    if any(len(row) != cols for row in m):
        raise ValueError("%s is ragged" % name)
    return len(m), cols


def matmul(a, b):
    n, k = _shape(a, "a")
    k2, m = _shape(b, "b")
    if k != k2:
        raise ValueError("cannot multiply %dx%d by %dx%d" % (n, k, k2, m))
    out = [[0] * m for _ in range(n)]
    for i in range(n):
        ai, oi = a[i], out[i]
        for p in range(k):
            x, bp = ai[p], b[p]
            for j in range(m):
                oi[j] += x * bp[j]
    return out


def transpose(a):
    _shape(a, "a")
    return [list(col) for col in zip(*a)]


def softmax_rows(m):
    out = []
    for row in m:
        top = max(row)
        if top == -math.inf:
            out.append([0] * len(row))
            continue
        exps = [math.exp(x - top) for x in row]
        total = sum(exps)
        out.append([e / total for e in exps])
    return out


def attention(q, k, v, opts=None):
    opts = opts or {}
    nq, d = _shape(q, "Q")
    nk, dk = _shape(k, "K")
    nv, _ = _shape(v, "V")
    if d != dk:
        raise ValueError("Q has %d columns but K has %d" % (d, dk))
    if nk != nv:
        raise ValueError("K has %d rows but V has %d" % (nk, nv))

    scale = 1 / math.sqrt(d)
    scores = [[x * scale for x in row] for row in matmul(q, transpose(k))]

    masks = []
    if opts.get("causal"):
        masks.append(causal_mask(nq, nk))
    mask = opts.get("mask")
    if mask is not None:
        if len(mask) != nq or any(len(r) != nk for r in mask):
            raise ValueError("mask must be %dx%d" % (nq, nk))
        masks.append(mask)
    for m in masks:
        for i in range(nq):
            for j in range(nk):
                if not m[i][j]:
                    scores[i][j] = -math.inf

    weights = softmax_rows(scores)
    # A fully masked row has all-zero weights, so its output is a zero vector (never NaN).
    return {"output": matmul(weights, v), "weights": weights}


def causal_mask(nq, nk=None):
    if nk is None:
        nk = nq
    if nq != int(nq) or nk != int(nk) or nq < 1 or nk < nq:
        raise ValueError("causalMask needs integers with 1 <= nq <= nk")
    nq, nk = int(nq), int(nk)
    offset = nk - nq
    return [[j <= i + offset for j in range(nk)] for i in range(nq)]


def split_heads(m, num_heads):
    _, cols = _shape(m, "matrix")
    if num_heads != int(num_heads) or num_heads < 1 or cols % num_heads != 0:
        raise ValueError("%d columns cannot be split into %s heads" % (cols, num_heads))
    dh = cols // int(num_heads)
    return [[row[h * dh:(h + 1) * dh] for row in m] for h in range(int(num_heads))]


def concat_heads(heads):
    if not heads:
        raise ValueError("no heads")
    rows = len(heads[0])
    if any(len(h) != rows for h in heads):
        raise ValueError("heads have different row counts")
    return [[x for h in heads for x in h[i]] for i in range(rows)]


def multi_head_attention(x, w, num_heads, opts=None):
    causal = bool((opts or {}).get("causal"))
    qs = split_heads(matmul(x, w["Wq"]), num_heads)
    ks = split_heads(matmul(x, w["Wk"]), num_heads)
    vs = split_heads(matmul(x, w["Wv"]), num_heads)
    results = [attention(qh, kh, vh, {"causal": causal}) for qh, kh, vh in zip(qs, ks, vs)]
    output = matmul(concat_heads([r["output"] for r in results]), w["Wo"])
    return {"output": output, "weights": [r["weights"] for r in results]}
