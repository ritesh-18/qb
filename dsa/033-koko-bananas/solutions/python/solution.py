# L1/L2: binary search the answer (speed in [1, max pile]); hours needed only falls as speed
#        rises -- O(n log max).
# L3: the same search over speeds 1..10^7, with time kept in integer hundredths of an hour so
#     the comparison is exact -- O(n log 10^7).


def _hours_at(piles: List[int], k: int) -> int:
    return sum((p + k - 1) // k for p in piles)


def min_eating_speed(piles: List[int], h: int) -> int:
    if not piles:
        raise ValueError("piles must not be empty")
    if h < len(piles):
        raise ValueError("h must be at least len(piles)")
    lo, hi = 1, max(piles)
    while lo < hi:  # smallest k with hours <= h
        mid = (lo + hi) // 2
        if _hours_at(piles, mid) <= h:
            hi = mid
        else:
            lo = mid + 1
    return lo


MAX_SPEED = 10_000_000


def min_speed_on_time(dist: List[int], hour: float) -> int:
    budget = math.floor(hour * 100 + 0.5)  # hundredths of an hour
    last = dist[-1]

    def can_arrive(s: int) -> bool:
        whole = 0  # whole hours for every ride but the last (you wait for the next train)
        for d in dist[:-1]:
            whole += (d + s - 1) // s
            if whole * 100 >= budget:
                return False  # no time left for the last ride
        left = budget - whole * 100
        return 100 * last <= left * s  # last / s <= left / 100

    if not can_arrive(MAX_SPEED):
        return -1
    lo, hi = 1, MAX_SPEED
    while lo < hi:
        mid = (lo + hi) // 2
        if can_arrive(mid):
            hi = mid
        else:
            lo = mid + 1
    return lo
