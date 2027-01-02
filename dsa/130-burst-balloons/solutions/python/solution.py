# Pad with 1 at both ends. best[l][r] = max coins from bursting every balloon
# strictly between l and r while l and r still stand; choosing k as the LAST
# balloon burst there splits it into (l, k) and (k, r) and earns v[l]*v[k]*v[r].
# L1/L2: interval DP by increasing gap, O(n^3) time, O(n^2) space. A transposed
#        copy of the table lets each (l, r) scan its row and column side by side.
# L3: record the best k per interval, then an iterative post-order over the
#     split tree (left part, right part, then k) gives the burst order, O(n^3).


def _validate(nums):
    for x in nums:
        if isinstance(x, bool) or not isinstance(x, (int, float)) or x != int(x) or x < 0:
            raise ValueError("balloon values must be non-negative integers")


def _solve(nums):
    _validate(nums)
    v = [1] + [int(x) for x in nums] + [1]
    N = len(v)
    best = [[0] * N for _ in range(N)]  # best[l][r]
    best_t = [[0] * N for _ in range(N)]  # best_t[r][l] == best[l][r]
    last = [[-1] * N for _ in range(N)]
    for gap in range(2, N):
        for l in range(N - gap):
            r = l + gap
            edge = v[l] * v[r]
            totals = [
                left + right + edge * vk
                for left, right, vk in zip(best[l][l + 1 : r], best_t[r][l + 1 : r], v[l + 1 : r])
            ]
            top = max(totals)
            best[l][r] = best_t[r][l] = top
            last[l][r] = l + 1 + totals.index(top)
    return best, last, N


def max_coins(nums: List[float]) -> int:
    best, _, N = _solve(nums)
    return best[0][N - 1]


def burst_order(nums: List[int]) -> List[int]:
    _, last, N = _solve(nums)
    order = []
    stack = [(0, N - 1, False)]
    while stack:
        l, r, emit = stack.pop()
        if r - l < 2:
            continue
        k = last[l][r]
        if emit:
            order.append(k - 1)  # padded index -> original index
            continue
        stack.append((l, r, True))  # runs after both halves
        stack.append((k, r, False))
        stack.append((l, k, False))  # popped first
    return order
