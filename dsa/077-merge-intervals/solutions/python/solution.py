# L1/L2 merge: sort a copy by start, then one sweep extending the last block. O(n log n).
# L3 interval_intersection: two pointers over both sorted lists. O(len(a) + len(b)).


def merge(intervals: List[List[int]]) -> List[List[int]]:
    for s, e in intervals:
        if s > e:
            raise ValueError(f"invalid interval [{s}, {e}]")
    out: List[List[int]] = []
    for s, e in sorted(intervals, key=lambda iv: iv[0]):
        if out and s <= out[-1][1]:
            # Overlaps or touches the current block: extend it (it may be fully contained).
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])  # a new list, never the caller's
    return out


def interval_intersection(a: List[List[int]], b: List[List[int]]) -> List[List[int]]:
    out: List[List[int]] = []
    i = j = 0
    while i < len(a) and j < len(b):
        lo = max(a[i][0], b[j][0])
        hi = min(a[i][1], b[j][1])
        if lo <= hi:
            out.append([lo, hi])
        # The interval that ends first can't meet anything later in the other list.
        if a[i][1] < b[j][1]:
            i += 1
        else:
            j += 1
    return out
