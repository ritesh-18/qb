# L1/L2: two pointers; process the side with the lower running max -- O(n) time, O(1) space.
# L3: min-heap flood fill from the border; always expand the lowest wall cell -- O(RC log RC).


def trap(heights: List[int]) -> int:
    i, j = 0, len(heights) - 1
    left_max = right_max = water = 0
    while i < j:
        hi, hj = heights[i], heights[j]
        if hi < hj:
            if hi >= left_max:
                left_max = hi
            else:
                water += left_max - hi
            i += 1
        else:
            if hj >= right_max:
                right_max = hj
            else:
                water += right_max - hj
            j -= 1
    return water


def trap_rain_water2_d(grid: List[List[int]]) -> int:
    rows = len(grid)
    if rows == 0:
        return 0
    cols = len(grid[0])
    if any(len(row) != cols for row in grid):
        raise ValueError("all rows must have the same length")
    if rows < 3 or cols < 3:
        return 0

    visited = [[False] * cols for _ in range(rows)]
    heap = []
    for r in range(rows):
        for c in range(cols):
            if r in (0, rows - 1) or c in (0, cols - 1):
                visited[r][c] = True
                heap.append((grid[r][c], r, c))
    heapify(heap)

    water = 0
    while heap:
        level, r, c = heappop(heap)
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and not visited[nr][nc]:
                visited[nr][nc] = True
                h = grid[nr][nc]
                if h < level:
                    water += level - h
                heappush(heap, (max(h, level), nr, nc))
    return water
