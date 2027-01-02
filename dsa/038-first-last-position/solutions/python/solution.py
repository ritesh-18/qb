# L1/L2: lower bound for the first index, upper bound - 1 for the last -- O(log n).
# L3: count = upper_bound(hi) - lower_bound(lo) -- O(log n).


def _lower_bound(nums: List[int], target: int) -> int:
    """First index i with nums[i] >= target."""
    lo, hi = 0, len(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo


def _upper_bound(nums: List[int], target: int) -> int:
    """First index i with nums[i] > target."""
    lo, hi = 0, len(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] <= target:
            lo = mid + 1
        else:
            hi = mid
    return lo


def search_range(nums: List[int], target: int) -> List[int]:
    first = _lower_bound(nums, target)
    if first == len(nums) or nums[first] != target:
        return [-1, -1]
    return [first, _upper_bound(nums, target) - 1]


def count_in_range(nums: List[int], lo: int, hi: int) -> int:
    if lo > hi:
        raise ValueError("lo must be <= hi")
    return _upper_bound(nums, hi) - _lower_bound(nums, lo)
