# L1 insert: one pass in three phases (before, overlapping/touching, after). O(n).
# L2 insert_many: sort only the new intervals, then merge two sorted lists. O(n + m log m).
# L3 RangeModule: sorted list of disjoint, non-adjacent half-open ranges; binary search to
# find the affected block, then splice it. O(log n + touched ranges) plus the list shift.


def _check_closed(interval: List[int]) -> None:
    s, e = interval
    if s > e:
        raise ValueError(f"invalid interval [{s}, {e}]")


def insert(intervals: List[List[int]], new_interval: List[int]) -> List[List[int]]:
    _check_closed(new_interval)
    s, e = new_interval
    n = len(intervals)
    out: List[List[int]] = []
    i = 0
    while i < n and intervals[i][1] < s:
        out.append(list(intervals[i]))
        i += 1
    while i < n and intervals[i][0] <= e:
        s = min(s, intervals[i][0])
        e = max(e, intervals[i][1])
        i += 1
    out.append([s, e])
    out.extend(list(iv) for iv in intervals[i:])
    return out


def insert_many(intervals: List[List[int]], new_intervals: List[List[int]]) -> List[List[int]]:
    for iv in new_intervals:
        _check_closed(iv)
    extra = sorted(new_intervals, key=lambda iv: iv[0])
    out: List[List[int]] = []

    def take(iv: List[int]) -> None:
        s, e = iv
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])

    i = j = 0
    while i < len(intervals) or j < len(extra):
        if j >= len(extra) or (i < len(intervals) and intervals[i][0] <= extra[j][0]):
            take(intervals[i])
            i += 1
        else:
            take(extra[j])
            j += 1
    return out


class RangeModule:
    def __init__(self):
        self._starts: List[int] = []
        self._ends: List[int] = []

    @staticmethod
    def _check(left: int, right: int) -> None:
        if not left < right:
            raise ValueError(f"need left < right, got [{left}, {right})")

    def add_range(self, left: int, right: int) -> None:
        self._check(left, right)
        # Ranges that overlap or are adjacent to [left, right) form one block [i, j).
        i = bisect_left(self._ends, left)
        j = bisect_right(self._starts, right)
        if i < j:
            left = min(left, self._starts[i])
            right = max(right, self._ends[j - 1])
        self._starts[i:j] = [left]
        self._ends[i:j] = [right]

    def remove_range(self, left: int, right: int) -> None:
        self._check(left, right)
        # Ranges strictly overlapping [left, right): end > left and start < right.
        i = bisect_right(self._ends, left)
        j = bisect_left(self._starts, right)
        if i >= j:
            return
        new_starts: List[int] = []
        new_ends: List[int] = []
        if self._starts[i] < left:  # piece sticking out on the left
            new_starts.append(self._starts[i])
            new_ends.append(left)
        if self._ends[j - 1] > right:  # piece sticking out on the right
            new_starts.append(right)
            new_ends.append(self._ends[j - 1])
        self._starts[i:j] = new_starts
        self._ends[i:j] = new_ends

    def query_range(self, left: int, right: int) -> bool:
        self._check(left, right)
        # The only range that can contain `left` is the first one ending after it.
        i = bisect_right(self._ends, left)
        return i < len(self._starts) and self._starts[i] <= left and right <= self._ends[i]

    def ranges(self) -> List[List[int]]:
        return [[s, e] for s, e in zip(self._starts, self._ends)]
