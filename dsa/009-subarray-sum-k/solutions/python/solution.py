# L1/L2: prefix sums + hash map of prefix counts: sum(i..j) == k  <=>  prefix[i] == prefix[j+1] - k -- O(n).
# L3 longest: remember the FIRST index of each prefix value -- O(n).
# L3 divisible: count prefix remainders mod k (Python's % is already non-negative) -- O(n).


def subarray_sum(nums: List[int], k: int) -> int:
    seen = Counter({0: 1})  # the empty prefix
    prefix = count = 0
    for x in nums:
        prefix += x
        count += seen[prefix - k]
        seen[prefix] += 1
    return count


def longest_subarray_with_sum(nums: List[int], k: int) -> Optional[List[int]]:
    first_at = {0: -1}  # prefix 0 "ends" before index 0
    prefix = 0
    best = None
    for j, x in enumerate(nums):
        prefix += x
        i = first_at.get(prefix - k)
        if i is not None:
            start = i + 1
            # scanning j upwards, an equal length found later has a larger start: strict '>' only
            if best is None or j - start > best[1] - best[0]:
                best = [start, j]
        first_at.setdefault(prefix, j)
    return best


def count_subarrays_divisible_by(nums: List[int], k: int) -> int:
    if not float(k).is_integer() or k < 1:
        raise ValueError(f"k must be a positive integer, got {k}")
    k = int(k)
    seen = Counter({0: 1})
    rem = count = 0
    for x in nums:
        rem = (rem + x) % k
        count += seen[rem]
        seen[rem] += 1
    return count
