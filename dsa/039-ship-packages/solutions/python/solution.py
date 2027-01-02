# L1/L2: binary search the capacity in [max weight, total]; greedy loading counts the days --
#        O(n log(sum)).
# L3: find that minimum capacity, then replay the greedy loading to build the plan -- O(n log(sum)).


def _validate(weights: List[int], days: int) -> None:
    if not weights:
        raise ValueError("weights must not be empty")
    if not float(days).is_integer() or days < 1:
        raise ValueError("days must be an integer >= 1")


def _days_needed(weights: List[int], capacity: int) -> int:
    days, load = 1, 0
    for w in weights:
        if load + w > capacity:
            days += 1
            load = 0
        load += w
    return days


def ship_within_days(weights: List[int], days: int) -> int:
    _validate(weights, days)
    lo, hi = max(weights), sum(weights)
    while lo < hi:
        mid = (lo + hi) // 2
        if _days_needed(weights, mid) <= days:
            hi = mid
        else:
            lo = mid + 1
    return lo


def ship_schedule(weights: List[int], days: int) -> List[List[int]]:
    capacity = ship_within_days(weights, days)
    plan, today, load = [], [], 0
    for w in weights:
        if load + w > capacity:
            plan.append(today)
            today, load = [], 0
        today.append(w)
        load += w
    plan.append(today)
    return plan
