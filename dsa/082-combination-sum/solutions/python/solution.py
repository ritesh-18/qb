# L1/L2 combination_sum: sort, then backtrack in lexicographic order, stopping after `limit`.
# A reachability table can_make[i][r] ("r can be formed from sorted[i:]") means we never enter
# a dead branch, so the work is proportional to the output. Table: O(n * target).
# L3 combination_sum4: DP over the target (outer loop) so order matters. O(n * target).

MOD = 1_000_000_007


def _is_int(x) -> bool:
    return not isinstance(x, bool) and (isinstance(x, int) or (isinstance(x, float) and x.is_integer()))


def _assert_candidates(candidates: List[int]) -> None:
    for c in candidates:
        if not _is_int(c) or c <= 0:
            raise ValueError(f"candidate {c} must be a positive integer")
    if len(set(candidates)) != len(candidates):
        raise ValueError("candidates must be distinct")


def _assert_target(target: int) -> None:
    if not _is_int(target) or target < 0:
        raise ValueError("target must be a non-negative integer")


def combination_sum(candidates: List[int], target: int, limit: float = math.inf) -> List[List[int]]:
    _assert_candidates(candidates)
    _assert_target(target)
    if limit != math.inf and (not _is_int(limit) or limit < 0):
        raise ValueError("limit must be a non-negative integer or Infinity")
    nums = sorted(int(c) for c in candidates)
    target = int(target)
    n = len(nums)

    # Unbounded-knapsack reachability, built from the last candidate backwards.
    can_make = [bytearray(target + 1) for _ in range(n + 1)]
    can_make[n][0] = 1
    for i in range(n - 1, -1, -1):
        row, below, c = can_make[i], can_make[i + 1], nums[i]
        for r in range(target + 1):
            row[r] = below[r] | (row[r - c] if r >= c else 0)  # skip c, or use c (again)

    out: List[List[int]] = []
    if limit == 0 or not can_make[0][target]:
        return out

    # Iterative DFS: each frame is (next index to try, remaining); cur holds the picks.
    cur: List[int] = []
    stack = [[0, target]]
    while stack:
        frame = stack[-1]
        j, remaining = frame
        if remaining == 0:
            out.append(cur[:])
            if len(out) >= limit:
                break
            stack.pop()
            if cur:
                cur.pop()
            continue
        while j < n and nums[j] <= remaining and not can_make[j][remaining - nums[j]]:
            j += 1  # dead branch: skip it without entering
        if j >= n or nums[j] > remaining:
            stack.pop()  # sorted: nothing after this fits either
            if cur:
                cur.pop()
            continue
        frame[0] = j + 1
        cur.append(nums[j])
        stack.append([j, remaining - nums[j]])  # `j`, not `j + 1`: reuse is allowed
    return out


def combination_sum4(nums: List[int], target: int) -> int:
    _assert_candidates(nums)
    _assert_target(target)
    target = int(target)
    ways = [0] * (target + 1)
    ways[0] = 1
    for t in range(1, target + 1):
        ways[t] = sum(ways[t - c] for c in nums if c <= t) % MOD
    return ways[target]
