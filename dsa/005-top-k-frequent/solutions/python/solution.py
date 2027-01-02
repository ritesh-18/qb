# L1/L2: count, then bucket sort by frequency; sort only the buckets used -- O(n + d log d) worst, ~O(n).
# L3 words: same buckets, ties alphabetical.
# L3 tracker: add/remove/count O(1); top(k) O(d) via buckets.


def _check_k(k) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 1:
        raise ValueError(f"k must be a positive integer, got {k}")


def _top_k_by_buckets(counts: Dict, k: int) -> List:
    if not counts:
        return []
    max_freq = max(counts.values())
    buckets = [[] for _ in range(max_freq + 1)]
    for x, c in counts.items():
        buckets[c].append(x)
    out = []
    for f in range(max_freq, 0, -1):
        for x in sorted(buckets[f]):
            out.append(x)
            if len(out) == k:
                return out
    return out


def top_kfrequent(nums: List[int], k: float) -> List[int]:
    _check_k(k)
    return _top_k_by_buckets(Counter(nums), int(k))


def top_kfrequent_words(words: List[str], k: int) -> List[str]:
    _check_k(k)
    return _top_k_by_buckets(Counter(words), int(k))


class FrequencyTracker:
    def __init__(self):
        self.counts = {}

    def add(self, item: str) -> None:
        self.counts[item] = self.counts.get(item, 0) + 1

    def remove(self, item: str) -> bool:
        c = self.counts.get(item)
        if not c:
            return False
        if c == 1:
            del self.counts[item]
        else:
            self.counts[item] = c - 1
        return True

    def count(self, item: str) -> int:
        return self.counts.get(item, 0)

    def top(self, k: int) -> List[str]:
        _check_k(k)
        return _top_k_by_buckets(self.counts, int(k))
