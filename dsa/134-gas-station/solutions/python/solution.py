# L1/L2: one greedy pass; when the tank goes negative, restart after that station,
#        O(n) time, O(1) space.
# L3: prefix sums P with a suffix minimum (trip before wrapping) and a running prefix
#     minimum (trip after wrapping) check each start in O(1), O(n) time and space.


def _validate(gas, cost):
    if len(gas) == 0 or len(gas) != len(cost):
        raise ValueError("gas and cost must be non-empty and the same length")


def can_complete_circuit(gas: List[int], cost: List[int]) -> int:
    _validate(gas, cost)
    total = tank = start = 0
    for i, (g, c) in enumerate(zip(gas, cost)):
        diff = g - c
        total += diff
        tank += diff
        if tank < 0:  # no station in start..i can be a valid start
            start, tank = i + 1, 0
    return start if total >= 0 else -1


def all_valid_starts(gas: List[int], cost: List[int]) -> List[int]:
    _validate(gas, cost)
    n = len(gas)
    P = [0] + list(itertools.accumulate(g - c for g, c in zip(gas, cost)))
    total = P[n]
    if total < 0:
        return []

    suf_min = [math.inf] * (n + 2)  # suf_min[j] = min(P[j..n])
    for j in range(n, -1, -1):
        suf_min[j] = min(P[j], suf_min[j + 1])

    result = []
    pre_min = math.inf  # min(P[1..s])
    for s in range(n):
        if s >= 1:
            pre_min = min(pre_min, P[s])
        before_wrap = suf_min[s + 1] >= P[s]
        after_wrap = total + pre_min >= P[s]
        if before_wrap and after_wrap:
            result.append(s)
    return result
