# Approach
# L1: byte-level BPE. Encode = UTF-8 bytes, then repeatedly apply the lowest-ranked
#     merge present in the sequence. Decode = concatenate each token's bytes.
# L2: training counts adjacent pairs (dict keeps first-seen order for the tie-break),
#     merges the most frequent pair, and repeats until vocab_size or no pair occurs twice.
# L3: per-message cost = count(content) + 4, plus 3 for the reply primer. fit_to_budget
#     keeps system messages and the last one, then adds older messages newest-first while
#     they fit. count() is memoised by content.

PER_MESSAGE = 4
REPLY_PRIMER = 3


def _merge_pair(ids: List[int], a: int, b: int, new_id: int) -> List[int]:
    """Replace every non-overlapping (a, b) pair, left to right, with new_id."""
    out = []
    i = 0
    while i < len(ids):
        if i + 1 < len(ids) and ids[i] == a and ids[i + 1] == b:
            out.append(new_id)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out


class BPETokenizer:
    def __init__(self, merges: List[List[int]]):
        self._merges = [(a, b) for a, b in merges]
        self._rank: Dict[Tuple[int, int], int] = {}
        self._bytes_of: List[bytes] = [bytes([i]) for i in range(256)]
        for i, (a, b) in enumerate(self._merges):
            if not (0 <= a < len(self._bytes_of) and 0 <= b < len(self._bytes_of)):
                raise ValueError(f"merge {i} uses unknown token")
            self._bytes_of.append(self._bytes_of[a] + self._bytes_of[b])
            self._rank[(a, b)] = i
        self._cache: Dict[str, int] = {}
        self._hits = 0
        self._misses = 0

    @staticmethod
    def train(corpus: str, vocab_size: int) -> 'BPETokenizer':
        if not isinstance(vocab_size, int) or vocab_size < 256:
            raise ValueError("vocab_size must be >= 256")
        ids = list(corpus.encode("utf-8"))
        merges: List[Tuple[int, int]] = []
        while 256 + len(merges) < vocab_size:
            counts = Counter(zip(ids, ids[1:]))  # insertion order = first occurrence
            if not counts:
                break
            pair, n = max(counts.items(), key=lambda kv: kv[1])  # max keeps the first on ties
            if n < 2:
                break
            ids = _merge_pair(ids, pair[0], pair[1], 256 + len(merges))
            merges.append(pair)
        return BPETokenizer([list(p) for p in merges])

    @property
    def merges(self) -> List[List[int]]:
        return [list(p) for p in self._merges]

    @property
    def vocab_size(self) -> int:
        return 256 + len(self._merges)

    def encode(self, text: str) -> List[int]:
        ids = list(text.encode("utf-8"))
        while len(ids) >= 2:
            ranked = [self._rank[p] for p in zip(ids, ids[1:]) if p in self._rank]
            if not ranked:
                break
            r = min(ranked)
            a, b = self._merges[r]
            ids = _merge_pair(ids, a, b, 256 + r)
        return ids

    def decode(self, ids: List[int]) -> str:
        parts = []
        for i in ids:
            if not 0 <= i < len(self._bytes_of):
                raise ValueError(f"unknown token id {i}")
            parts.append(self._bytes_of[i])
        return b"".join(parts).decode("utf-8", errors="replace")

    def count(self, text: str) -> int:
        if text in self._cache:
            self._hits += 1
            return self._cache[text]
        self._misses += 1
        n = len(self.encode(text))
        self._cache[text] = n
        return n

    def count_messages(self, messages: List[dict]) -> int:
        return REPLY_PRIMER + sum(self.count(m["content"]) + PER_MESSAGE for m in messages)

    def fit_to_budget(self, messages: List[dict], max_tokens: int) -> List[dict]:
        if not messages:
            return []
        last = len(messages) - 1
        cost = lambda m: self.count(m["content"]) + PER_MESSAGE
        keep = {last} | {i for i, m in enumerate(messages) if m["role"] == "system"}
        total = REPLY_PRIMER + sum(cost(messages[i]) for i in keep)
        if total > max_tokens:
            raise Exception(f"system + last message exceed the budget ({total} > {max_tokens})")
        for i in range(last - 1, -1, -1):
            if i in keep:
                continue
            c = cost(messages[i])
            if total + c > max_tokens:
                break  # keep the conversation contiguous: never skip a newer message
            total += c
            keep.add(i)
        return [m for i, m in enumerate(messages) if i in keep]

    def cache_stats(self) -> dict:
        return {"hits": self._hits, "misses": self._misses}
