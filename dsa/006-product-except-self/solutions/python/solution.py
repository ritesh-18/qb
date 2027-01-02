# L1/L2: prefix products left-to-right into the output, then a running suffix product
#        right-to-left -- O(n) time, O(1) extra space.
# L3: the same two passes over the grid in row-major order, modulo 12345 -- O(rows * cols).

MOD = 12345


def product_except_self(nums: List[int]) -> List[int]:
    n = len(nums)
    out = [1] * n
    left = 1
    for i in range(n):
        out[i] = left
        left *= nums[i]
    right = 1
    for i in range(n - 1, -1, -1):
        out[i] *= right
        right *= nums[i]
    return out


def construct_product_matrix(grid: List[List[int]]) -> List[List[int]]:
    out = [[0] * len(row) for row in grid]
    left = 1
    for r, row in enumerate(grid):
        for c, v in enumerate(row):
            out[r][c] = left
            left = left * (v % MOD) % MOD
    right = 1
    for r in range(len(grid) - 1, -1, -1):
        row = grid[r]
        for c in range(len(row) - 1, -1, -1):
            out[r][c] = out[r][c] * right % MOD
            right = right * (row[c] % MOD) % MOD
    return out
