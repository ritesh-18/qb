# L1 subsets: backtracking; every node of the recursion tree is a subset. O(n * 2^n).
# L2 subsets_lazy: the same walk as a generator with an explicit pick stack, O(n) memory.
# L3 subsets_with_sum: include/exclude search pruned by the min/max sum still reachable
# from each index (values may be negative, so "stop when too big" would be wrong).


def _assert_distinct(nums: List[int]) -> None:
    if len(set(nums)) != len(nums):
        raise ValueError("subsets: nums must contain distinct values (see question 084 for duplicates)")


def subsets(nums: List[int]) -> List[List[int]]:
    _assert_distinct(nums)
    out: List[List[int]] = []
    cur: List[int] = []

    def go(start: int) -> None:
        out.append(cur[:])
        for i in range(start, len(nums)):
            cur.append(nums[i])
            go(i + 1)
            cur.pop()

    go(0)
    return out


def subsets_lazy(nums: List[int]) -> Iterator[List[int]]:
    _assert_distinct(nums)
    cur: List[int] = []
    picked: List[int] = []  # picked[d] = index in nums of cur[d]
    yield []
    nxt = 0
    while True:
        if nxt < len(nums):
            # Go deeper: add nums[nxt].
            cur.append(nums[nxt])
            picked.append(nxt)
            yield cur[:]
            nxt += 1
        elif picked:
            # Dead end: undo the last pick and try the element after it instead.
            cur.pop()
            nxt = picked.pop() + 1
        else:
            return


def subsets_with_sum(nums: List[int], target: int) -> List[List[int]]:
    _assert_distinct(nums)
    n = len(nums)
    min_rest = [0] * (n + 1)
    max_rest = [0] * (n + 1)
    for i in range(n - 1, -1, -1):
        min_rest[i] = min_rest[i + 1] + min(nums[i], 0)
        max_rest[i] = max_rest[i + 1] + max(nums[i], 0)
    out: List[List[int]] = []
    cur: List[int] = []

    def go(i: int, need: int) -> None:
        if need < min_rest[i] or need > max_rest[i]:
            return  # target unreachable from here
        if i == n:
            out.append(cur[:])  # bounds are both 0 here, so need == 0
            return
        cur.append(nums[i])
        go(i + 1, need - nums[i])
        cur.pop()
        go(i + 1, need)

    go(0, target)
    return out
