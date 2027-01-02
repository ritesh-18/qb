# L1/L2: binary search; one half of [lo, hi] is always sorted -- check whether target lies in
#        it -- O(log n).
# L3: with duplicates, when nums[lo] == nums[mid] == nums[hi] shrink both ends --
#     O(log n) typical, O(n) worst case.


def search_rotated(nums: List[int], target: int) -> int:
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        m = nums[mid]
        if m == target:
            return mid
        if nums[lo] <= m:  # left half [lo, mid] is sorted
            if nums[lo] <= target < m:
                hi = mid - 1
            else:
                lo = mid + 1
        else:              # right half [mid, hi] is sorted
            if m < target <= nums[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1


def search_rotated_with_duplicates(nums: List[int], target: int) -> bool:
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        m = nums[mid]
        if m == target:
            return True
        left = nums[lo]
        if left == m == nums[hi]:
            lo += 1  # can't tell which half is sorted; neither end is the target
            hi -= 1
        elif left <= m:
            if left <= target < m:
                hi = mid - 1
            else:
                lo = mid + 1
        else:
            if m < target <= nums[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return False
