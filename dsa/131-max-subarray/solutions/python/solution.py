# L1: Kadane's algorithm, O(n) time, O(1) space.
# L2: Kadane that also tracks where the current run starts, O(n) time, O(1) space.
# L3: circular max = max(best normal subarray, total - smallest subarray), O(n) time, O(1) space.


def _check_non_empty(nums):
    if len(nums) == 0:
        raise ValueError("nums must contain at least one element")


def max_subarray(nums: List[int]) -> int:
    _check_non_empty(nums)
    cur = best = nums[0]
    for x in nums[1:]:
        cur = max(x, cur + x)  # best sum of a subarray ending here
        best = max(best, cur)
    return best


def max_subarray_range(nums: List[int]) -> dict:
    _check_non_empty(nums)
    cur = best = nums[0]
    cur_start = best_start = best_end = 0
    for i in range(1, len(nums)):
        x = nums[i]
        if cur >= 0:  # extending keeps the earlier (smaller) start on ties
            cur += x
        else:
            cur, cur_start = x, i
        if cur > best:  # strictly better only, so the first best wins
            best, best_start, best_end = cur, cur_start, i
    return {"sum": best, "start": best_start, "end": best_end}


def max_circular_subarray(nums: List[int]) -> int:
    _check_non_empty(nums)
    total = 0
    cur_max, best_max = 0, -math.inf
    cur_min, best_min = 0, math.inf
    for x in nums:
        total += x
        cur_max = max(x, cur_max + x)
        best_max = max(best_max, cur_max)
        cur_min = min(x, cur_min + x)
        best_min = min(best_min, cur_min)
    if best_max < 0:  # all negative: total - best_min would be the empty subarray
        return best_max
    return max(best_max, total - best_min)
