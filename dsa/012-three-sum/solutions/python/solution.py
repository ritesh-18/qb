# L1/L2: sort, fix the smallest value, two-pointer the rest, skipping duplicates -- O(n^2).
# L2 closest: same sweep, tracking the best sum -- O(n^2).
# L3: reduce k-sum to (k-1)-sum down to a two-pointer 2-sum, with pruning -- O(n^(k-1)).


def three_sum(nums: List[int]) -> List[List[int]]:
    a = sorted(nums)
    n = len(a)
    result = []
    for i in range(n - 2):
        first = a[i]
        if first > 0:
            break  # everything to the right is positive too
        if i > 0 and first == a[i - 1]:
            continue
        lo, hi = i + 1, n - 1
        while lo < hi:
            s = first + a[lo] + a[hi]
            if s < 0:
                lo += 1
            elif s > 0:
                hi -= 1
            else:
                result.append([first, a[lo], a[hi]])
                lo += 1
                hi -= 1
                while lo < hi and a[lo] == a[lo - 1]:
                    lo += 1
    return result


def three_sum_closest(nums: List[int], target: int) -> int:
    if len(nums) < 3:
        raise ValueError("need at least 3 numbers")
    a = sorted(nums)
    best = a[0] + a[1] + a[2]
    for i in range(len(a) - 2):
        lo, hi = i + 1, len(a) - 1
        while lo < hi:
            s = a[i] + a[lo] + a[hi]
            if abs(s - target) < abs(best - target):
                best = s
            if s < target:
                lo += 1
            elif s > target:
                hi -= 1
            else:
                return s  # can't get closer than exact
    return best


def k_sum(nums: List[int], k: float, target: int) -> List[List[int]]:
    if not float(k).is_integer() or k < 2:
        raise ValueError("k must be an integer >= 2")
    return _k_sum_from(sorted(nums), 0, int(k), target)


def _k_sum_from(a: List[int], start: int, k: int, target: int) -> List[List[int]]:
    n = len(a)
    result = []
    if n - start < k:
        return result
    if k == 2:
        lo, hi = start, n - 1
        while lo < hi:
            s = a[lo] + a[hi]
            if s < target:
                lo += 1
            elif s > target:
                hi -= 1
            else:
                result.append([a[lo], a[hi]])
                lo += 1
                hi -= 1
                while lo < hi and a[lo] == a[lo - 1]:
                    lo += 1
        return result
    for i in range(start, n - k + 1):
        v = a[i]
        if i > start and v == a[i - 1]:
            continue
        if v * k > target:
            break  # the smallest possible sum from here is already too big
        if v + a[-1] * (k - 1) < target:
            continue  # the largest possible sum using v is still too small
        for rest in _k_sum_from(a, i + 1, k - 1, target - v):
            result.append([v] + rest)
    return result
