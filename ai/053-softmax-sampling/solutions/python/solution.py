# L1: stable softmax subtracts the max before exp(); argmax keeps the first maximum.
# L2: mulberry32 PRNG in 32-bit integer math; filter_logits applies temperature, then
#     top-k and top-p masks (masked logits become -inf); sample walks the inverse CDF.
# L3: penalties per distinct generated token (CTRL repetition, presence, frequency),
#     then logit bias, where a bias <= -100 bans the token.

EPS = 1e-9
_MASK32 = 0xFFFFFFFF


def softmax(logits):
    if not logits:
        raise ValueError("softmax of an empty array")
    top = max(logits)
    if top == -math.inf:
        raise ValueError("every logit is -Infinity")
    exps = [math.exp(x - top) for x in logits]
    total = sum(exps)
    return [e / total for e in exps]


def argmax(xs):
    if not xs:
        raise ValueError("argmax of an empty array")
    best = 0
    for i in range(1, len(xs)):
        if xs[i] > xs[best]:
            best = i
    return best


def _imul(a, b):
    return (a * b) & _MASK32


def mulberry32(seed):
    state = int(seed) & _MASK32

    def next_float():
        nonlocal state
        state = (state + 0x6D2B79F5) & _MASK32
        t = state
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & _MASK32
        return ((t ^ (t >> 14)) & _MASK32) / 4294967296

    return next_float


def _rank(xs):
    """Indices by value descending; ties keep the lower index first."""
    return sorted(range(len(xs)), key=lambda i: (-xs[i], i))


def _validate(opts, vocab):
    temperature = opts.get("temperature", 1)
    top_k = opts.get("topK")
    top_p = opts.get("topP")
    if not (temperature >= 0) or not math.isfinite(temperature):
        raise ValueError("temperature must be >= 0")
    if top_k is not None and (top_k != int(top_k) or top_k < 1):
        raise ValueError("topK must be an integer >= 1")
    if top_p is not None and not (0 < top_p <= 1):
        raise ValueError("topP must be in (0, 1]")
    if vocab == 0:
        raise ValueError("no logits")


def filter_logits(logits, opts=None):
    opts = opts or {}
    _validate(opts, len(logits))
    temperature = opts.get("temperature", 1)
    top_k = opts.get("topK")
    top_p = opts.get("topP")

    if temperature == 0:
        best = argmax(logits)
        return [x if i == best else -math.inf for i, x in enumerate(logits)]

    out = [x / temperature for x in logits]

    if top_k is not None and top_k < len(out):
        keep = set(_rank(out)[:int(top_k)])
        out = [x if i in keep else -math.inf for i, x in enumerate(out)]

    if top_p is not None and top_p < 1:
        probs = softmax(out)
        keep = set()
        cum = 0.0
        for i in _rank(probs):
            keep.add(i)
            cum += probs[i]
            if cum >= top_p - EPS:  # include the token that crosses the line
                break
        out = [x if i in keep else -math.inf for i, x in enumerate(out)]
    return out


def sample(logits, opts, rng):
    filtered = filter_logits(logits, opts)
    if opts.get("temperature", 1) == 0:
        return argmax(filtered)
    probs = softmax(filtered)
    r = rng()
    cum = 0.0
    last = -1
    for i, p in enumerate(probs):
        if p == 0:
            continue
        last = i
        cum += p
        if r < cum:
            return i
    return last  # r was just below 1 and rounding left cum slightly short


def apply_penalties(logits, opts):
    generated = opts["generated"]
    repetition = opts.get("repetitionPenalty", 1)
    presence = opts.get("presencePenalty", 0)
    frequency = opts.get("frequencyPenalty", 0)
    logit_bias = opts.get("logitBias") or {}
    if not (repetition > 0):
        raise ValueError("repetitionPenalty must be > 0")

    out = list(logits)
    counts = Counter()
    for tid in generated:
        if tid != int(tid) or not 0 <= tid < len(out):
            raise ValueError("token id %s out of range" % tid)
        counts[int(tid)] += 1

    for tid, n in counts.items():
        x = out[tid]
        # Dividing a negative logit would RAISE it, so negative logits are multiplied instead.
        x = x / repetition if x > 0 else x * repetition
        out[tid] = x - (presence + frequency * n)

    for key, bias in logit_bias.items():
        tid = float(key)
        if tid != int(tid) or not 0 <= tid < len(out):
            raise ValueError("logitBias token %s out of range" % key)
        tid = int(tid)
        out[tid] = -math.inf if bias <= -100 else out[tid] + bias
    return out
