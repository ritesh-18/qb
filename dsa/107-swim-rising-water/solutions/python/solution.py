# L1/L2: "minimax" Dijkstra: a path costs its highest cell, so relax with max(t, cell),
#        O(R * C * log(R * C)).
# L3: Kruskal-style union-find: add neighbour steps cheapest effort first until the start
#     and end cells are connected, O(R * C * log(R * C)).


def _validate(grid):
    if not grid or not grid[0]:
        raise ValueError("grid must have at least one cell")
    cols = len(grid[0])
    for row in grid:
        if len(row) != cols:
            raise ValueError("grid rows must all have the same length")
        for x in row:
            if not math.isfinite(x):
                raise ValueError(f"cell values must be finite numbers, got {x}")
    return len(grid), cols


def swim_in_water(grid: List[List[float]]) -> int:
    rows, cols = _validate(grid)
    target = (rows - 1, cols - 1)
    best = [[math.inf] * cols for _ in range(rows)]
    best[0][0] = grid[0][0]
    heap = [(grid[0][0], 0, 0)]
    while heap:
        t, r, c = heappop(heap)
        if t > best[r][c]:
            continue  # stale entry
        if (r, c) == target:
            return t
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols:
                nt = max(t, grid[nr][nc])
                if nt < best[nr][nc]:
                    best[nr][nc] = nt
                    heappush(heap, (nt, nr, nc))
    return best[rows - 1][cols - 1]  # not reached: every cell is connected


def minimum_effort_path(heights: List[List[int]]) -> int:
    rows, cols = _validate(heights)
    total = rows * cols
    if total == 1:
        return 0
    edges = []
    for r, row in enumerate(heights):
        below = heights[r + 1] if r + 1 < rows else None
        for c, h in enumerate(row):
            cell = r * cols + c
            if c + 1 < cols:
                edges.append((abs(h - row[c + 1]), cell, cell + 1))
            if below is not None:
                edges.append((abs(h - below[c]), cell, cell + cols))
    edges.sort()

    parent = list(range(total))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]  # path halving
            x = parent[x]
        return x

    for effort, a, b in edges:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            if find(0) == find(total - 1):
                return effort
    return 0
