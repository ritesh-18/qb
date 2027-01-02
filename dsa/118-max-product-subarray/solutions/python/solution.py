# L1 + L2: one pass tracking the largest and the smallest product of a subarray ending here
#          (a negative number swaps them); O(n) time, O(1) space.
# L3: the same scan, also remembering where the current best and worst runs start; O(n).


def _validate(nums):
    if len(nums) == 0:
        raise ValueError("nums must not be empty")
    for x in nums:
        if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
            raise ValueError("nums must be finite numbers")


def max_product(nums: List[float]) -> float:
    _validate(nums)
    hi = lo = best = nums[0]
    for x in nums[1:]:
        a, b = hi * x, lo * x
        hi, lo = max(x, a, b), min(x, a, b)
        if hi > best:
            best = hi
    return best + 0  # turns -0.0 into 0


def max_product_subarray(nums: List[int]) -> dict:
    _validate(nums)
    hi, hi_start = nums[0], 0
    lo, lo_start = nums[0], 0
    best, best_start, best_end = nums[0], 0, 0
    for i in range(1, len(nums)):
        x = nums[i]
        # End at i by starting fresh, extending the best run, or extending the worst run.
        options = ((x, i), (hi * x, hi_start), (lo * x, lo_start))
        hi, hi_start = max(options, key=lambda o: o[0])
        lo, lo_start = min(options, key=lambda o: o[0])
        if hi > best:
            best, best_start, best_end = hi, hi_start, i
    return {"product": best + 0, "start": best_start, "end": best_end}
