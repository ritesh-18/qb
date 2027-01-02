# Multi-source BFS: every rotten orange starts in the queue at minute 0. FIFO order means cells
# leave the queue in order of their minute, so the first time a fresh orange is reached is the
# earliest it can rot.
# L1/L2 oranges_rotting: the latest rot time, or -1 if some fresh orange is never reached. O(rows * cols).
# L3 rot_timeline: the minute each cell rots (-1 for empty/never), optionally spreading diagonally too.

STRAIGHT = ((-1, 0), (1, 0), (0, -1), (0, 1))
WITH_DIAGONALS = STRAIGHT + ((-1, -1), (-1, 1), (1, -1), (1, 1))


def _rot_times(grid: List[List[int]], diagonal: bool) -> List[List[int]]:
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    time = [[-1] * cols for _ in range(rows)]
    queue = deque()
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                time[r][c] = 0
                queue.append((r, c))

    dirs = WITH_DIAGONALS if diagonal else STRAIGHT
    while queue:
        r, c = queue.popleft()
        nxt = time[r][c] + 1
        for dr, dc in dirs:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1 and time[nr][nc] == -1:
                time[nr][nc] = nxt
                queue.append((nr, nc))
    return time


def oranges_rotting(grid: List[List[int]]) -> int:
    time = _rot_times(grid, False)
    minutes = 0
    for r, row in enumerate(grid):
        for c, v in enumerate(row):
            if v != 1:
                continue
            if time[r][c] == -1:
                return -1  # a fresh orange no rotten one can reach
            minutes = max(minutes, time[r][c])
    return minutes


def rot_timeline(grid: List[List[int]], options: dict = None) -> List[List[int]]:
    diagonal = bool((options or {}).get('diagonal', False))
    return _rot_times(grid, diagonal)
