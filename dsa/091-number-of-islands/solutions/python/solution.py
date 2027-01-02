# L1/L2 num_islands: iterative DFS flood fill with an explicit stack and a separate "seen" grid,
#    so the caller's grid is left untouched. O(rows * cols) time and space.
# L3 num_islands_ii: union-find (path compression + union by size) over the cells added so far.
#    O(k * alpha(rows * cols)) for k positions.


def num_islands(grid: List[List[int]]) -> int:
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    if rows == 0 or cols == 0:
        return 0

    seen = [[False] * cols for _ in range(rows)]
    islands = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] != 1 or seen[r][c]:
                continue
            islands += 1
            seen[r][c] = True  # mark when pushed, not when popped, so nothing is pushed twice
            stack = [(r, c)]
            while stack:
                cr, cc = stack.pop()
                for nr, nc in ((cr - 1, cc), (cr + 1, cc), (cr, cc - 1), (cr, cc + 1)):
                    if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1 and not seen[nr][nc]:
                        seen[nr][nc] = True
                        stack.append((nr, nc))
    return islands


def num_islands_ii(rows: int, cols: int, positions: List[List[int]]) -> List[int]:
    parent = [-1] * (rows * cols)  # -1 means water
    size = [0] * (rows * cols)

    def find(x: int) -> int:
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:  # path compression
            parent[x], x = root, parent[x]
        return root

    islands = 0
    result = []
    for r, c in positions:
        if r != int(r) or c != int(c) or not (0 <= r < rows and 0 <= c < cols):
            raise ValueError(f'position [{r}, {c}] is outside a {rows} x {cols} grid')
        r, c = int(r), int(c)
        idx = r * cols + c
        if parent[idx] != -1:  # already land
            result.append(islands)
            continue
        parent[idx] = idx
        size[idx] = 1
        islands += 1
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if not (0 <= nr < rows and 0 <= nc < cols):
                continue
            n = nr * cols + nc
            if parent[n] == -1:
                continue
            a, b = find(idx), find(n)
            if a == b:
                continue
            if size[a] < size[b]:  # union by size
                a, b = b, a
            parent[b] = a
            size[a] += size[b]
            islands -= 1  # two islands became one
        result.append(islands)
    return result
