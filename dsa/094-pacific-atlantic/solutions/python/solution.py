# Reverse the flow: multi-source BFS from each ocean's edge cells, walking UPHILL
# (a neighbour at least as high can flow down to us). A cell drains into an ocean iff it's reached.
# L1-L3 pacific_atlantic: two oceans, top+left and bottom+right. O(rows * cols).
# L3 drains_to_all: any list of oceans, each a list of edges. O(oceans * rows * cols).

EDGES = ('top', 'bottom', 'left', 'right')


def pacific_atlantic(heights: List[List[int]]) -> List[List[int]]:
    return drains_to_all(heights, [['top', 'left'], ['bottom', 'right']])


def drains_to_all(heights: List[List[int]], oceans: List[List[str]]) -> List[List[int]]:
    if not oceans:
        raise ValueError('at least one ocean is required')
    for ocean in oceans:
        if not ocean:
            raise ValueError('an ocean needs at least one edge')
        for e in ocean:
            if e not in EDGES:
                raise ValueError(f'unknown edge: {e}')
    rows = len(heights)
    cols = len(heights[0]) if rows else 0
    if rows == 0 or cols == 0:
        return []

    reached_by = [[0] * cols for _ in range(rows)]  # how many oceans each cell drains into
    for ocean in oceans:
        seen = [[False] * cols for _ in range(rows)]
        queue = deque()

        def seed(r: int, c: int) -> None:
            if not seen[r][c]:
                seen[r][c] = True
                queue.append((r, c))

        for e in ocean:
            if e == 'top':
                for c in range(cols):
                    seed(0, c)
            elif e == 'bottom':
                for c in range(cols):
                    seed(rows - 1, c)
            elif e == 'left':
                for r in range(rows):
                    seed(r, 0)
            else:
                for r in range(rows):
                    seed(r, cols - 1)

        while queue:
            r, c = queue.popleft()
            here = heights[r][c]
            for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= nr < rows and 0 <= nc < cols and not seen[nr][nc] and heights[nr][nc] >= here:
                    seen[nr][nc] = True
                    queue.append((nr, nc))

        for r in range(rows):
            for c in range(cols):
                if seen[r][c]:
                    reached_by[r][c] += 1

    target = len(oceans)
    return [[r, c] for r in range(rows) for c in range(cols) if reached_by[r][c] == target]
