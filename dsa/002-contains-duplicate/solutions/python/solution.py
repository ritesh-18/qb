# L1/L2: hash set of seen values -- O(n) time, O(n) space.
# L3 nearby: sliding-window set of the last k values -- O(n) time, O(k) space.
# L3 almost: buckets of width valueDiff + 1 over a sliding window -- O(n) time, O(k) space.


def contains_duplicate(nums: List[int]) -> bool:
    seen = set()
    for x in nums:
        if x in seen:
            return True
        seen.add(x)
    return False


def first_repeated(nums: List[int]) -> Optional[int]:
    seen = set()
    for x in nums:
        if x in seen:
            return x
        seen.add(x)
    return None


def contains_nearby_duplicate(nums: List[int], k: int) -> bool:
    if k <= 0:
        return False
    window = set()
    for i, x in enumerate(nums):
        if x in window:
            return True
        window.add(x)
        if len(window) > k:
            window.discard(nums[i - k])
    return False


def contains_nearby_almost_duplicate(nums: List[int], index_diff: int, value_diff: int) -> bool:
    if index_diff <= 0 or value_diff < 0:
        return False
    width = value_diff + 1
    buckets = {}  # bucket id -> the one value from the window in that bucket
    for i, x in enumerate(nums):
        b = x // width  # floor division, so negatives land in the right bucket
        if b in buckets:
            return True
        left = buckets.get(b - 1)
        if left is not None and x - left <= value_diff:
            return True
        right = buckets.get(b + 1)
        if right is not None and right - x <= value_diff:
            return True
        buckets[b] = x
        if i >= index_diff:
            del buckets[nums[i - index_diff] // width]
    return False
