# Sort so equal values sit together, then backtrack picking each VALUE at most once per depth.
# L1/L2 subsets_with_dup: work proportional to the number of distinct subsets.
# L3 subsets_with_dup_of_size: same walk, stopping at size k and pruning when too few remain.


def subsets_with_dup(nums: List[int]) -> List[List[int]]:
    vals = sorted(nums)
    out: List[List[int]] = []
    cur: List[int] = []

    def go(start: int) -> None:
        out.append(cur[:])
        for i in range(start, len(vals)):
            if i > start and vals[i] == vals[i - 1]:
                continue  # same value at the same depth: already explored
            cur.append(vals[i])
            go(i + 1)
            cur.pop()

    go(0)
    return out


def subsets_with_dup_of_size(nums: List[int], k: float) -> List[List[int]]:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 0:
        raise ValueError("k must be a non-negative integer")
    k = int(k)
    vals = sorted(nums)
    n = len(vals)
    out: List[List[int]] = []
    cur: List[int] = []

    def go(start: int) -> None:
        if len(cur) == k:
            out.append(cur[:])
            return
        for i in range(start, n):
            if n - i < k - len(cur):
                break  # not enough elements left to reach size k
            if i > start and vals[i] == vals[i - 1]:
                continue
            cur.append(vals[i])
            go(i + 1)
            cur.pop()

    if k <= n:
        go(0)
    return out
