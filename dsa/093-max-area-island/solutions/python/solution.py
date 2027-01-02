# Label every island once with an iterative flood fill (explicit stack), recording each island's area.
# L1-L3 max_area_of_island: the largest recorded area. O(rows * cols).
# L3 largest_island_with_one_flip: for each water cell, 1 + the areas of the distinct islands
#    around it (an island can touch a cell from two sides, so de-duplicate ids). O(rows * cols).


def _label_islands(grid: List[List[int]]) -> Tuple[List[List[int]], List[int]]:
    """Returns (label, area): label[r][c] is an island id (1, 2, ...) or 0 for water; area[id] its size."""
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    label = [[0] * cols for _ in range(rows)]
    area = [0]
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] != 1 or label[r][c]:
                continue
            island = len(area)
            label[r][c] = island
            stack = [(r, c)]
            size = 0
            while stack:
                cr, cc = stack.pop()
                size += 1
                for nr, nc in ((cr - 1, cc), (cr + 1, cc), (cr, cc - 1), (cr, cc + 1)):
                    if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1 and not label[nr][nc]:
                        label[nr][nc] = island
                        stack.append((nr, nc))
            area.append(size)
    return label, area


def max_area_of_island(grid: List[List[int]]) -> int:
    return max(_label_islands(grid)[1])


def largest_island_with_one_flip(grid: List[List[int]]) -> int:
    label, area = _label_islands(grid)
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    best = max(area)  # flipping nothing is allowed
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 1:
                continue
            ids = set()
            for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= nr < rows and 0 <= nc < cols and label[nr][nc]:
                    ids.add(label[nr][nc])
            best = max(best, 1 + sum(area[i] for i in ids))
    return best
