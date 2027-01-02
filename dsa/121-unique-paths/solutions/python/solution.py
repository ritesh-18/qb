# L1: rolling one-row DP, O(m * n) time, O(n) space.
# L2: the same rolling row, zeroing blocked cells, counts mod 1e9+7, O(m * n).
# L3: suffix-cost DP from the bottom-right, then a greedy forward walk preferring
#     'D' on ties for the lexicographically smallest optimal path, O(m * n).

MOD = 1_000_000_007


def _is_pos_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x) and x >= 1


def unique_paths(m: float, n: int) -> int:
    if not _is_pos_int(m) or not _is_pos_int(n):
        raise ValueError("m and n must be positive integers")
    m, n = int(m), int(n)
    row = [1] * n
    for _ in range(1, m):
        for c in range(1, n):
            row[c] += row[c - 1]
    return row[-1]


def unique_paths_with_obstacles(grid: List[List[int]]) -> int:
    if not grid or not grid[0]:
        return 0
    n = len(grid[0])
    dp = [0] * n
    dp[0] = 1
    for row in grid:
        for c in range(n):
            if row[c] == 1:
                dp[c] = 0
            elif c > 0:
                dp[c] = (dp[c] + dp[c - 1]) % MOD
    return dp[-1]


def min_path_sum(grid: List[List[int]]) -> dict:
    if not grid or not grid[0]:
        raise ValueError("grid must be non-empty")
    m, n = len(grid), len(grid[0])
    # cost[r][c] = cheapest sum from (r, c) to the bottom-right corner, inclusive.
    cost = [[0] * n for _ in range(m)]
    for r in range(m - 1, -1, -1):
        for c in range(n - 1, -1, -1):
            here = grid[r][c]
            if r == m - 1 and c == n - 1:
                cost[r][c] = here
            elif r == m - 1:
                cost[r][c] = here + cost[r][c + 1]
            elif c == n - 1:
                cost[r][c] = here + cost[r + 1][c]
            else:
                cost[r][c] = here + min(cost[r + 1][c], cost[r][c + 1])

    moves, r, c = [], 0, 0
    while r != m - 1 or c != n - 1:
        if r + 1 < m and (c + 1 >= n or cost[r + 1][c] <= cost[r][c + 1]):
            moves.append("D")
            r += 1
        else:
            moves.append("R")
            c += 1
    return {"sum": cost[0][0], "path": "".join(moves)}
