# L1 + L2: rolling DP, best(i) = max(best(i-1), best(i-2) + nums[i]); O(n) time, O(1) space.
# L3: full DP table, then walk back from the end to recover the chosen houses; O(n) time and space.


def _validate(nums):
    for x in nums:
        if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or x < 0:
            raise ValueError("amounts must be non-negative numbers")


def rob(nums: List[int]) -> int:
    _validate(nums)
    skip, take = 0, 0  # best before the previous house, best so far
    for x in nums:
        skip, take = take, max(take, skip + x)
    return take


def rob_with_plan(nums: List[int]) -> dict:
    _validate(nums)
    n = len(nums)
    best = [0] * (n + 1)  # best[i] = best total using houses 0..i-1
    for i in range(1, n + 1):
        best[i] = max(best[i - 1], (best[i - 2] if i >= 2 else 0) + nums[i - 1])

    houses = []
    i = n
    while i >= 1:
        if best[i] == best[i - 1]:
            i -= 1  # house i-1 skipped
        else:
            houses.append(i - 1)  # house i-1 robbed, so i-2 was not
            i -= 2
    houses.reverse()
    return {"total": best[n], "houses": houses}
