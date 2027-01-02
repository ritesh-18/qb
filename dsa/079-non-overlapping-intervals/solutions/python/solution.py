# Greedy by earliest end: the interval that finishes first leaves the most room for the rest.
# L1/L2 erase_overlap_intervals: O(n log n). L3 max_non_overlapping_set: same greedy, returns
# the kept indexes sorted. find_min_arrow_shots: same greedy on closed intervals. O(n log n).


def _check_half_open(intervals: List[List[int]]) -> None:
    for s, e in intervals:
        if not s < e:
            raise ValueError(f"invalid interval [{s}, {e}]: need start < end")


def _greedy_keep(intervals: List[List[int]]) -> List[int]:
    kept: List[int] = []
    last_end = -math.inf
    for i in sorted(range(len(intervals)), key=lambda i: intervals[i][1]):
        s, e = intervals[i]
        if s >= last_end:  # half-open: starting exactly where the last one ends is fine
            kept.append(i)
            last_end = e
    return kept


def erase_overlap_intervals(intervals: List[List[int]]) -> int:
    _check_half_open(intervals)
    return len(intervals) - len(_greedy_keep(intervals))


def max_non_overlapping_set(intervals: List[List[int]]) -> List[int]:
    _check_half_open(intervals)
    return sorted(_greedy_keep(intervals))


def find_min_arrow_shots(points: List[List[int]]) -> int:
    for s, e in points:
        if s > e:
            raise ValueError(f"invalid balloon [{s}, {e}]")
    arrows = 0
    arrow_at = -math.inf
    # Shoot at the end of the balloon that ends first; it bursts all that start at or before it.
    for s, e in sorted(points, key=lambda p: p[1]):
        if s > arrow_at:
            arrows += 1
            arrow_at = e
    return arrows
