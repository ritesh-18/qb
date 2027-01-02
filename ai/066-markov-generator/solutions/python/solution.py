# L1: split on whitespace; map each state (tuple of `order` words) to an insertion-ordered
#     next-word counter; remember each text's first `order` words as a start state.
# L2: generate: pick a start state (or use the given one), then repeatedly sample the next word
#     by cumulative counts in first-seen order; stop on maxWords, a dead end, or a stop token.
# L3: temperature reweights counts as (c / max)^(1/T); maxOverlap drops any candidate that
#     would complete a run of maxOverlap + 1 consecutive training words (set of spans, cached).


def _is_int(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and float(x).is_integer()


def _pick(candidates: List[Tuple[str, int]], temperature: float, rng) -> str:
    # Divide by the max count first so count^(1/T) can't overflow at low T.
    top = max(c for _, c in candidates)
    weights = [(c / top) ** (1 / temperature) for _, c in candidates]
    r = rng() * sum(weights)
    cum = 0.0
    for (word, _), w in zip(candidates, weights):
        cum += w
        if r < cum:
            return word
    return candidates[-1][0]


class MarkovChain:  # L1, L2, L3
    def __init__(self, order: int = 1):
        if not _is_int(order) or order < 1:
            raise ValueError("order must be a positive integer")
        self.order = int(order)
        self._chain = {}  # state tuple -> {next word: count}, in first-seen order
        self._starts = []
        self._texts = []
        self._span_cache = {}

    def train(self, text: str) -> None:
        words = text.split()
        n = self.order
        if len(words) <= n:
            return  # no transition to learn
        self._texts.append(words)
        self._span_cache.clear()
        self._starts.append(words[:n])
        for i in range(len(words) - n):
            nxt = self._chain.setdefault(tuple(words[i:i + n]), {})
            w = words[i + n]
            nxt[w] = nxt.get(w, 0) + 1

    def transitions(self, state: List[str]) -> Dict[str, int]:
        if len(state) != self.order:
            raise ValueError(f"state must have exactly {self.order} words")
        return dict(self._chain.get(tuple(state), {}))

    @property
    def start_states(self) -> List[List[str]]:
        return [list(s) for s in self._starts]

    def _spans(self, length: int) -> Set[tuple]:
        """All runs of `length` consecutive training words, cached per length."""
        if length not in self._span_cache:
            self._span_cache[length] = {
                tuple(words[i:i + length]) for words in self._texts for i in range(len(words) - length + 1)
            }
        return self._span_cache[length]

    def generate(self, opts: dict) -> dict:
        rng = opts["rng"]
        max_words = opts.get("maxWords", 50)
        stop_tokens = opts.get("stopTokens") or []
        temperature = opts.get("temperature", 1)
        max_overlap = opts.get("maxOverlap")
        start = opts.get("start")
        if not self._starts and start is None:
            raise RuntimeError("chain is untrained")
        if not _is_int(max_words) or max_words < 1:
            raise ValueError("maxWords must be a positive integer")
        if not (temperature > 0 and math.isfinite(temperature)):
            raise ValueError("temperature must be > 0")
        if max_overlap is not None and (not _is_int(max_overlap) or max_overlap <= self.order):
            # order + 1 consecutive words always come from training, so the limit must be above order
            raise ValueError("maxOverlap must be an integer greater than order")

        if start is not None:
            if len(start) < self.order:
                raise ValueError(f"start must have at least {self.order} words")
        else:
            start = self._starts[min(len(self._starts) - 1, int(rng() * len(self._starts)))]

        words = list(start)
        forbidden = None if max_overlap is None else self._spans(int(max_overlap) + 1)

        def done(stopped_by: str) -> dict:
            return {"text": " ".join(words), "words": words, "stoppedBy": stopped_by}

        while True:
            if len(words) >= max_words:
                return done("max")
            nxt = self._chain.get(tuple(words[-self.order:]))
            if not nxt:
                return done("dead-end")
            candidates = list(nxt.items())
            if forbidden is not None and len(words) >= max_overlap:
                tail = tuple(words[-int(max_overlap):])
                candidates = [(w, c) for w, c in candidates if tail + (w,) not in forbidden]
                if not candidates:
                    return done("overlap")
            word = _pick(candidates, temperature, rng)
            words.append(word)
            if any(word.endswith(s) for s in stop_tokens):
                return done("stop")
