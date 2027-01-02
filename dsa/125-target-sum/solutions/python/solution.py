# Signs split nums into P (given '+') and the rest, so P - (S - P) = target and
# P = (S + target) / 2: counting sign assignments = counting subsets summing to P.
# L1: 0/1-knapsack subset count, O(n * P) time, O(P) space. Each number's pass
#     is new[s] = old[s] + old[s - x], done as one whole-row shift-and-add.
# L2: the same count mod 1e9+7, O(n * P).
# L3: backtracking, '+' before '-' for sorted output, pruning any branch whose
#     remaining gap exceeds the suffix sum, O(2^n) worst case.

MOD = 1_000_000_007


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and math.isfinite(x) and x == int(x)


def _validate(nums, target):
    if not _is_int(target):
        raise ValueError("target must be an integer")
    for x in nums:
        if not _is_int(x) or x < 0:
            raise ValueError("nums must be non-negative integers")
    return [int(x) for x in nums], int(target)


def _subset_target(nums, target):
    total = sum(nums)
    if abs(target) > total or (total + target) % 2:
        return -1
    return (total + target) // 2


def _count_subsets(nums, p, mod=None):
    ways = [1] + [0] * p
    for x in nums:
        # Shifting the old row right by x and adding uses each number at most once.
        ways = ways[:x] + [a + b for a, b in zip(ways[x:], ways)]
        if mod:
            ways = [v % mod for v in ways]
    return ways[p]


def find_target_sum_ways(nums: List[float], target: float) -> int:
    nums, target = _validate(nums, target)
    p = _subset_target(nums, target)
    return 0 if p < 0 else _count_subsets(nums, p)


def target_sum_ways_mod(nums: List[int], target: int) -> int:
    nums, target = _validate(nums, target)
    p = _subset_target(nums, target)
    return 0 if p < 0 else _count_subsets(nums, p, MOD)


def list_expressions(nums: List[int], target: int) -> List[str]:
    nums, target = _validate(nums, target)
    n = len(nums)
    suffix = [0] * (n + 1)  # suffix[i] = sum(nums[i:])
    for i in range(n - 1, -1, -1):
        suffix[i] = suffix[i + 1] + nums[i]

    out, parts = [], []

    def go(i, total):
        if abs(target - total) > suffix[i]:
            return
        if i == n:
            out.append("".join(parts))
            return
        x = nums[i]
        for sign, step in (("+", x), ("-", -x)):  # '+' sorts before '-'
            parts.append(sign + str(x))
            go(i + 1, total + step)
            parts.pop()

    go(0, 0)
    return out
