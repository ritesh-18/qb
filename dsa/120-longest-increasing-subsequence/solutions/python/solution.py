# L1 + L2: patience sorting, tails[k] = smallest last value of an increasing subsequence of
#          length k + 1, updated with a binary search (bisect_left keeps it strict); O(n log n).
# L3: the same scan on indices plus a parent link per element, then walk back from the last
#     tail; O(n log n). countLIS: O(n^2) DP of (length, count) for subsequences ending at i.


def length_of_lis(nums: List[int]) -> int:
    tails = []
    for x in nums:
        k = bisect_left(tails, x)
        if k == len(tails):
            tails.append(x)
        else:
            tails[k] = x
    return len(tails)


def longest_increasing_subsequence(nums: List[int]) -> List[int]:
    tail_val, tail_idx = [], []
    parent = [-1] * len(nums)
    for i, x in enumerate(nums):
        k = bisect_left(tail_val, x)
        if k > 0:
            parent[i] = tail_idx[k - 1]
        if k == len(tail_val):
            tail_val.append(x)
            tail_idx.append(i)
        else:
            tail_val[k] = x
            tail_idx[k] = i
    out = []
    cur = tail_idx[-1] if tail_idx else -1
    while cur != -1:
        out.append(nums[cur])
        cur = parent[cur]
    out.reverse()
    return out


def count_lis(nums: List[int]) -> int:
    n = len(nums)
    if n == 0:
        return 0
    length = [1] * n  # LIS length ending at i
    count = [1] * n   # how many such subsequences
    for i in range(n):
        xi, li, ci = nums[i], 1, 1
        for j in range(i):
            if nums[j] < xi:
                lj = length[j] + 1
                if lj > li:
                    li, ci = lj, count[j]
                elif lj == li:
                    ci += count[j]
        length[i], count[i] = li, ci
    best = max(length)
    return sum(c for l, c in zip(length, count) if l == best)
