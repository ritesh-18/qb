# L1/L2: binary search comparing nums[mid] with nums[hi]; the minimum stays in [lo, hi] -- O(log n).
# L3: with duplicates, when nums[mid] == nums[hi] drop hi (its value survives at mid) --
#     O(log n) typical, O(n) worst case.


def find_rotation_count(nums: List[int]) -> int:
    if not nums:
        raise ValueError("nums must not be empty")
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] > nums[hi]:
            lo = mid + 1  # mid is in the larger left part: the drop is to the right
        else:
            hi = mid      # mid is in the smaller right part: min is mid or left of it
    return lo


def find_min(nums: List[int]) -> int:
    return nums[find_rotation_count(nums)]


def find_min_with_duplicates(nums: List[int]) -> int:
    if not nums:
        raise ValueError("nums must not be empty")
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] > nums[hi]:
            lo = mid + 1
        elif nums[mid] < nums[hi]:
            hi = mid
        else:
            hi -= 1  # can't tell which side; nums[hi] has a copy at mid, so dropping it is safe
    return nums[lo]
