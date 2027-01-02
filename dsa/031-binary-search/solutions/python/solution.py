# L1/L2: classic binary search over the inclusive range [lo, hi] -- O(log n).
# L2 insert: lower bound over the half-open range [lo, hi) -- O(log n).
# L3: gallop (double hi until reader.get(hi) >= target), then binary search -- O(log k) reads.


def binary_search(nums: List[int], target: int) -> int:
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        v = nums[mid]
        if v == target:
            return mid
        if v < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def search_insert(nums: List[int], target: int) -> int:
    # invariant: everything before lo is < target, everything from hi on is >= target
    lo, hi = 0, len(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo


def search_unknown_size(reader: 'ArrayReader', target: int) -> int:
    lo, hi = 0, 1
    while reader.get(hi) < target:  # out-of-bounds reads return a huge value
        lo = hi + 1
        hi *= 2
    while lo <= hi:
        mid = (lo + hi) // 2
        v = reader.get(mid)
        if v == target:
            return mid
        if v < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
