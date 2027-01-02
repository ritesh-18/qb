# L1/L2 can_attend_meetings: sort by start, check neighbours. O(n log n).
# min_meeting_rooms: sweep sorted starts against sorted ends. O(n log n).
# L3 assign_rooms: a heap of busy rooms keyed by end time and a heap of free room numbers,
# so every meeting gets the lowest-numbered free room. O(n log n).


def _check(intervals: List[List[int]]) -> None:
    for s, e in intervals:
        if not s < e:
            raise ValueError(f"invalid meeting [{s}, {e}]: need start < end")


def can_attend_meetings(intervals: List[List[int]]) -> bool:
    _check(intervals)
    ordered = sorted(intervals, key=lambda iv: iv[0])
    return all(ordered[i][0] >= ordered[i - 1][1] for i in range(1, len(ordered)))


def min_meeting_rooms(intervals: List[List[int]]) -> int:
    _check(intervals)
    starts = sorted(s for s, _ in intervals)
    ends = sorted(e for _, e in intervals)
    in_use = best = j = 0
    for s in starts:
        # Every meeting ending at or before this start has handed its room back.
        while ends[j] <= s:
            j += 1
            in_use -= 1
        in_use += 1
        best = max(best, in_use)
    return best


def assign_rooms(intervals: List[List[int]]) -> List[int]:
    _check(intervals)
    order = sorted(range(len(intervals)), key=lambda i: (intervals[i][0], i))
    busy: List[Tuple[int, int]] = []  # (end, room)
    free: List[int] = []
    room = [0] * len(intervals)
    opened = 0
    for i in order:
        s, e = intervals[i]
        while busy and busy[0][0] <= s:
            heappush(free, heappop(busy)[1])
        if free:
            r = heappop(free)
        else:
            r = opened
            opened += 1
        room[i] = r
        heappush(busy, (e, r))
    return room
