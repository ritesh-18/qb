# L1/L2: binary search the cap in [max, total]; greedily count parts needed -- O(n log(sum)).
# L3: greedy at the optimal cap, closing a part early when the remaining elements are only just
#     enough to give every remaining part one -- O(n log(sum)).


def _validate(nums: List[int], k) -> None:
    if not float(k).is_integer() or k < 1 or k > len(nums):
        raise ValueError(f"k must be an integer in 1..{len(nums)}")


def _parts_needed(nums: List[int], cap: int) -> int:
    parts, total = 1, 0
    for x in nums:
        if total + x > cap:
            parts += 1
            total = 0
        total += x
    return parts


def split_array(nums: List[int], k: float) -> int:
    _validate(nums, k)
    lo, hi = max(nums), sum(nums)
    # smallest cap needing at most k parts; fewer parts can always be split further
    while lo < hi:
        mid = (lo + hi) // 2
        if _parts_needed(nums, mid) <= k:
            hi = mid
        else:
            lo = mid + 1
    return lo


def split_array_parts(nums: List[int], k: int) -> List[List[int]]:
    cap = split_array(nums, k)
    n = len(nums)
    parts, current, total = [], [], 0
    for i, x in enumerate(nums):
        still_needed = k - len(parts) - 1  # parts needed after the current one
        if current and (total + x > cap or n - i <= still_needed):
            parts.append(current)
            current, total = [], 0
        current.append(x)
        total += x
    parts.append(current)
    return parts
