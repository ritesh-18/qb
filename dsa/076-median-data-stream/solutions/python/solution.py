# Two heaps: a max-heap (stored negated) for the smaller half, a min-heap for the larger half.
# L1/L2 MedianFinder: add_num O(log n), find_median O(1).
# L3 median_sliding_window: the same two heaps with lazy deletion, O(n log n) overall.
# Heap entries are (value, index) so each one is unique even when values repeat.


class MedianFinder:
    def __init__(self):
        self._low: List[int] = []   # max-heap via negation: smaller half
        self._high: List[int] = []  # min-heap: larger half

    @property
    def size(self) -> int:
        return len(self._low) + len(self._high)

    def add_num(self, num: int) -> None:
        if not self._low or num <= -self._low[0]:
            heappush(self._low, -num)
        else:
            heappush(self._high, num)
        # Keep len(low) == len(high) or len(low) == len(high) + 1.
        if len(self._low) > len(self._high) + 1:
            heappush(self._high, -heappop(self._low))
        elif len(self._high) > len(self._low):
            heappush(self._low, -heappop(self._high))

    def find_median(self) -> float:
        if self.size == 0:
            raise ValueError("no numbers added yet")
        if len(self._low) > len(self._high):
            return -self._low[0]
        return (-self._low[0] + self._high[0]) / 2


def median_sliding_window(nums: List[int], k: int) -> List[float]:
    n = len(nums)
    if isinstance(k, bool) or not isinstance(k, int) or k < 1 or k > n:
        raise ValueError(f"k must be an integer from 1 to {n}")

    low: List[Tuple[int, int]] = []   # (-value, -index): max-heap of the smaller half
    high: List[Tuple[int, int]] = []  # (value, index): min-heap of the larger half
    dead: Set[int] = set()
    sizes = {"low": 0, "high": 0}  # live entries in each heap

    def low_top() -> Tuple[int, int]:
        v, i = low[0]
        return -v, -i

    def prune() -> None:
        # Drop dead entries from the tops so both peeks are always live.
        while low and -low[0][1] in dead:
            dead.discard(-heappop(low)[1])
        while high and high[0][1] in dead:
            dead.discard(heappop(high)[1])

    def rebalance() -> None:
        if sizes["low"] > sizes["high"] + 1:
            v, i = heappop(low)
            heappush(high, (-v, -i))
            sizes["low"] -= 1
            sizes["high"] += 1
        elif sizes["high"] > sizes["low"]:
            v, i = heappop(high)
            heappush(low, (-v, -i))
            sizes["high"] -= 1
            sizes["low"] += 1
        prune()

    def add(i: int) -> None:
        if sizes["low"] == 0 or (nums[i], i) < low_top():
            heappush(low, (-nums[i], -i))
            sizes["low"] += 1
        else:
            heappush(high, (nums[i], i))
            sizes["high"] += 1
        rebalance()

    def remove(i: int) -> None:
        dead.add(i)
        # Entries are unique, so i lives in `low` exactly when it is <= low's top.
        if (nums[i], i) <= low_top():
            sizes["low"] -= 1
        else:
            sizes["high"] -= 1
        prune()
        rebalance()

    def median() -> float:
        if k % 2 == 1:
            return low_top()[0]
        return (low_top()[0] + high[0][0]) / 2

    for i in range(k):
        add(i)
    out = [median()]
    for i in range(k, n):
        add(i)
        remove(i - k)
        out.append(median())
    return out
