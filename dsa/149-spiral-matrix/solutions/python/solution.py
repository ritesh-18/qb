# L1: shrink four boundaries (top, bottom, left, right) ring by ring. O(rows * cols).
# L2: ring L starts after rows*cols - (rows-2L)(cols-2L) cells, which grows with L, so
#     binary search the ring holding k, then walk its four sides arithmetically.
#     O(log min(rows, cols)) per query.
# L3: walk right/down/left/up, turning clockwise when the next cell is off the grid or
#     already filled. O(rows * cols).

_MAX_SAFE = 2 ** 53 - 1


def _is_int(v):
    return not isinstance(v, bool) and isinstance(v, (int, float)) and v == int(v)


def spiral_order(matrix: List[List[int]]) -> List[int]:
    if not matrix:
        return []
    cols = len(matrix[0])
    if any(len(row) != cols for row in matrix):
        raise ValueError("rows must all have the same length")
    out = []
    top, bottom, left, right = 0, len(matrix) - 1, 0, cols - 1
    while top <= bottom and left <= right:
        out.extend(matrix[top][c] for c in range(left, right + 1))
        top += 1
        out.extend(matrix[r][right] for r in range(top, bottom + 1))
        right -= 1
        if top <= bottom:  # skip the bottom row if it's the row we just walked
            out.extend(matrix[bottom][c] for c in range(right, left - 1, -1))
            bottom -= 1
        if left <= right:
            out.extend(matrix[r][left] for r in range(bottom, top - 1, -1))
            left += 1
    return out


def spiral_cell_at(rows: int, cols: int, k: float) -> List[int]:
    for name, v in (("rows", rows), ("cols", cols)):
        if not _is_int(v) or v < 1 or v > _MAX_SAFE:
            raise ValueError(f"{name} must be a positive integer")
    rows, cols = int(rows), int(cols)
    total = rows * cols
    if total > _MAX_SAFE:
        raise ValueError("grid too large")
    if not _is_int(k) or k < 0 or k >= total:
        raise ValueError("k out of range")
    k = int(k)

    def cells_before(layer):  # everything outside the inner (rows-2L) x (cols-2L) block
        return total - (rows - 2 * layer) * (cols - 2 * layer)

    lo, hi = 0, (min(rows, cols) + 1) // 2 - 1  # largest ring L with cells_before(L) <= k
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if cells_before(mid) <= k:
            lo = mid
        else:
            hi = mid - 1
    L = lo
    o = k - cells_before(L)
    h, w = rows - 2 * L, cols - 2 * L
    if h == 1:
        return [L, L + o]
    if w == 1:
        return [L + o, L]
    if o < w:
        return [L, L + o]  # top row, left to right
    o -= w
    if o < h - 1:
        return [L + 1 + o, L + w - 1]  # right column, downwards
    o -= h - 1
    if o < w - 1:
        return [L + h - 1, L + w - 2 - o]  # bottom row, right to left
    o -= w - 1
    return [L + h - 2 - o, L]  # left column, upwards


def generate_spiral(rows: int, cols: float) -> List[List[int]]:
    if not _is_int(rows) or not _is_int(cols) or rows < 0 or cols < 0:
        raise ValueError("rows and cols must be non-negative integers")
    rows, cols = int(rows), int(cols)
    if rows == 0 or cols == 0:
        return []
    out = [[0] * cols for _ in range(rows)]
    dirs = ((0, 1), (1, 0), (0, -1), (-1, 0))
    r = c = d = 0
    for v in range(1, rows * cols + 1):
        out[r][c] = v
        nr, nc = r + dirs[d][0], c + dirs[d][1]
        if not (0 <= nr < rows and 0 <= nc < cols) or out[nr][nc]:
            d = (d + 1) % 4  # turn clockwise
        r, c = r + dirs[d][0], c + dirs[d][1]
    return out
