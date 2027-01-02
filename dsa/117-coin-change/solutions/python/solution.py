# L1 + L2: unbounded-knapsack DP, fewest[a] = min over coins c of fewest[a - c] + 1;
#          O(amount * k) time, O(amount) space.
# L3: plan: walk back through the same table, taking any coin that drops the count by one.
#     combinations: ways[a] += ways[a - c] with coins on the outer loop, so each multiset
#     is counted once; O(amount * k) time, O(amount) space.

_INF = float("inf")


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and math.isfinite(x) and x == int(x)


def _validate(coins, amount):
    if not _is_int(amount) or amount < 0:
        raise ValueError("amount must be a non-negative integer")
    for c in coins:
        if not _is_int(c) or c < 1:
            raise ValueError("coins must be positive integers")
    return sorted({int(c) for c in coins}), int(amount)


def _fewest_table(coins, amount):
    fewest = [0] + [_INF] * amount
    for c in coins:
        for a in range(c, amount + 1):
            v = fewest[a - c] + 1
            if v < fewest[a]:
                fewest[a] = v
    return fewest


def coin_change(coins: List[float], amount: int) -> int:
    coins, amount = _validate(coins, amount)
    best = _fewest_table(coins, amount)[amount]
    return -1 if best == _INF else best


def coin_change_plan(coins: List[int], amount: int) -> Optional[List[int]]:
    coins, amount = _validate(coins, amount)
    fewest = _fewest_table(coins, amount)
    if fewest[amount] == _INF:
        return None
    plan, a = [], amount
    while a > 0:
        # Any coin leading to a state one coin cheaper belongs to some optimal plan.
        c = next(c for c in coins if c <= a and fewest[a - c] == fewest[a] - 1)
        plan.append(c)
        a -= c
    return sorted(plan, reverse=True)


def count_combinations(coins: List[int], amount: int) -> int:
    coins, amount = _validate(coins, amount)
    ways = [1] + [0] * amount
    for c in coins:
        for a in range(c, amount + 1):
            ways[a] += ways[a - c]
    return ways[amount]
