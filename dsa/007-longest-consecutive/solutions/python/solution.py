# L1/L2: hash set; only start walking from run starts (x - 1 absent) -- O(n).
# L3 run: same walk, remember start and length (ties -> smallest start).
# L3 tracker: boundary map -- only the two ends of each run keep an accurate length; add O(1).


def _best_run(nums: List[int]) -> Optional[Tuple[int, int]]:
    values = set(nums)
    best = None
    for x in values:  # iterate the set, not the list, so duplicates don't repeat walks
        if x - 1 in values:
            continue
        length = 1
        while x + length in values:
            length += 1
        if best is None or length > best[1] or (length == best[1] and x < best[0]):
            best = (x, length)
    return best


def longest_consecutive(nums: List[int]) -> int:
    best = _best_run(nums)
    return best[1] if best else 0


def longest_consecutive_run(nums: List[int]) -> List[int]:
    best = _best_run(nums)
    if not best:
        return []
    start, length = best
    return list(range(start, start + length))


class ConsecutiveTracker:
    def __init__(self):
        self.run_length = {}
        self.best = 0

    def add(self, x: int) -> None:
        if x in self.run_length:
            return
        left = self.run_length.get(x - 1, 0)   # run ending at x - 1
        right = self.run_length.get(x + 1, 0)  # run starting at x + 1
        length = left + 1 + right
        self.run_length[x] = length
        self.run_length[x - left] = length
        self.run_length[x + right] = length
        self.best = max(self.best, length)

    def longest(self) -> int:
        return self.best
