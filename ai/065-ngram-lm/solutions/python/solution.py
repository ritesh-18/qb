# L1: pad each sentence with order-1 <s> and one </s>; for every position count the word after
#     every context length 0..order-1 (tuple keys), so backoff tables come for free.
# L2: add-k smoothing (c + k) / (total + k*V), plain MLE when k = 0 (0 for an unseen context);
#     perplexity = exp(-mean log p), summing logs to avoid underflow; any p = 0 -> infinity.
# L3: backoff: left-pad the history with <s>, try the longest context first and drop the oldest
#     token until a seen one is found; sample by walking the cumulative counts of sorted keys.

BOS = "<s>"
EOS = "</s>"


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def _sample(counts: Dict[str, int], rng) -> str:
    """Weighted pick; keys are sorted so the result depends only on the counts and rng."""
    keys = sorted(counts)
    r = rng() * sum(counts.values())
    cum = 0
    for key in keys:
        cum += counts[key]
        if r < cum:
            return key
    return keys[-1]  # guards against rng() returning exactly 1


class NGramModel:  # L1, L2, L3
    def __init__(self, order: int = 2, opts: dict = None):
        if not _is_int(order) or order < 1:
            raise ValueError("order must be a positive integer")
        k = (opts or {}).get("k", 0)
        if not (k >= 0 and math.isfinite(k)):
            raise ValueError("k must be a finite number >= 0")
        self.order = int(order)
        self.k = k
        self._table = defaultdict(Counter)  # context tuple -> next word -> count
        self._totals = Counter()
        self._vocab = set()

    def _padded(self, tokens: List[str]) -> List[str]:
        return [BOS] * (self.order - 1) + list(tokens) + [EOS]

    def train(self, sentences: List[List[str]]) -> None:
        pad = self.order - 1
        for tokens in sentences:
            seq = self._padded(tokens)
            for i in range(pad, len(seq)):
                word = seq[i]
                self._vocab.add(word)
                for m in range(pad + 1):  # every context length, needed for backoff
                    key = tuple(seq[i - m:i])
                    self._table[key][word] += 1
                    self._totals[key] += 1

    def _key(self, context: List[str]) -> tuple:
        if len(context) != self.order - 1:
            raise ValueError(f"context must have exactly {self.order - 1} tokens")
        return tuple(context)

    def count(self, context: List[str], word: str) -> int:
        key = self._key(context)
        return self._table[key][word] if key in self._table else 0

    def context_count(self, context: List[str]) -> int:
        return self._totals.get(self._key(context), 0)

    @property
    def vocab_size(self) -> int:
        """Distinct predictable tokens: every training word plus </s>, never <s>."""
        return len(self._vocab)

    def prob(self, context: List[str], word: str) -> float:
        c = self.count(context, word)
        total = self._totals.get(tuple(context), 0)
        if self.k == 0:
            return 0 if total == 0 else c / total  # avoid 0/0 for unseen contexts
        return (c + self.k) / (total + self.k * len(self._vocab))

    def perplexity(self, sentences: List[List[str]]) -> float:
        pad = self.order - 1
        log_sum, n = 0.0, 0
        for tokens in sentences:
            seq = self._padded(tokens)
            for i in range(pad, len(seq)):
                p = self.prob(seq[i - pad:i], seq[i])
                if p == 0:
                    return math.inf
                log_sum += math.log(p)
                n += 1
        if n == 0:
            raise ValueError("perplexity needs at least one sentence")
        return math.exp(-log_sum / n)

    def next_counts(self, context: List[str]) -> dict:
        pad = self.order - 1
        # left-pad so a short context still means "start of sentence", keep the last `pad` tokens
        history = ([BOS] * pad + list(context))[-pad:] if pad else []
        for m in range(len(history), -1, -1):
            ctx = history[len(history) - m:]
            nxt = self._table.get(tuple(ctx))
            if nxt:
                return {"contextUsed": ctx, "counts": dict(nxt)}
        return {"contextUsed": [], "counts": {}}

    def generate(self, opts: dict) -> List[str]:
        rng = opts["rng"]
        max_tokens = opts.get("maxTokens", 50)
        if not self._vocab:
            raise RuntimeError("model is untrained")
        if not _is_int(max_tokens) or max_tokens < 0:
            raise ValueError("maxTokens must be a non-negative integer")
        history = list(opts.get("prefix", []))
        out = []
        while len(out) < max_tokens:
            word = _sample(self.next_counts(history)["counts"], rng)
            if word == EOS:
                break
            out.append(word)
            history.append(word)
        return out
