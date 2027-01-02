# L1/L2: one pass with a hash map of first indices -- O(n) time, O(n) space.
# L2 sorted: two pointers from both ends -- O(n) time, O(1) space.
# L3 all pairs: count values, pair each a with target - a -- O(n + d log d).
# L3 stream: add O(1), find O(distinct values).


def two_sum(nums: List[int], target: int) -> Optional[List[int]]:
    first_index = {}
    for j, x in enumerate(nums):
        i = first_index.get(target - x)
        if i is not None:
            return [i, j]
        first_index.setdefault(x, j)
    return None


def two_sum_sorted(sorted: List[int], target: int) -> Optional[List[int]]:
    lo, hi = 0, len(sorted) - 1
    while lo < hi:
        s = sorted[lo] + sorted[hi]
        if s == target:
            return [lo, hi]
        if s < target:
            lo += 1
        else:
            hi -= 1
    return None


def two_sum_all_pairs(nums: List[int], target: int) -> List[List[int]]:
    counts = Counter(nums)
    pairs = []
    for a, c in counts.items():
        b = target - a
        if (a < b and b in counts) or (a == b and c >= 2):
            pairs.append([a, b])
    pairs.sort()
    return pairs


class TwoSumStream:
    def __init__(self):
        self.counts = Counter()

    def add(self, n: int) -> None:
        self.counts[n] += 1

    def find(self, target: int) -> bool:
        for a, c in self.counts.items():
            b = target - a
            if (b != a and b in self.counts) or (b == a and c >= 2):
                return True
        return False
