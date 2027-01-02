# L1/L2 solve: every 'O' connected to the border is safe. Multi-source BFS from all border 'O'
#    cells marks them; every other 'O' is captured in place. O(rows * cols).
# L3 count_closed_regions: flood each 'O' region fully with an explicit stack (never stop early,
#    or its cells get counted again later) and count the ones that never touch the border.


def solve(board: List[List[str]]) -> None:
    rows = len(board)
    cols = len(board[0]) if rows else 0
    if rows == 0 or cols == 0:
        return

    safe = [[False] * cols for _ in range(rows)]
    queue = deque()

    def seed(r: int, c: int) -> None:
        if board[r][c] == 'O' and not safe[r][c]:
            safe[r][c] = True
            queue.append((r, c))

    for c in range(cols):
        seed(0, c)
        seed(rows - 1, c)
    for r in range(rows):
        seed(r, 0)
        seed(r, cols - 1)
    while queue:
        r, c = queue.popleft()
        if r > 0:
            seed(r - 1, c)
        if r + 1 < rows:
            seed(r + 1, c)
        if c > 0:
            seed(r, c - 1)
        if c + 1 < cols:
            seed(r, c + 1)

    for r in range(rows):
        row = board[r]
        for c in range(cols):
            if row[c] == 'O' and not safe[r][c]:
                row[c] = 'X'


def count_closed_regions(board: List[List[str]]) -> int:
    rows = len(board)
    cols = len(board[0]) if rows else 0
    seen = [[False] * cols for _ in range(rows)]
    closed = 0
    for r in range(rows):
        for c in range(cols):
            if board[r][c] != 'O' or seen[r][c]:
                continue
            touches_border = False
            seen[r][c] = True
            stack = [(r, c)]
            while stack:
                cr, cc = stack.pop()
                if cr == 0 or cc == 0 or cr == rows - 1 or cc == cols - 1:
                    touches_border = True
                for nr, nc in ((cr - 1, cc), (cr + 1, cc), (cr, cc - 1), (cr, cc + 1)):
                    if 0 <= nr < rows and 0 <= nc < cols and board[nr][nc] == 'O' and not seen[nr][nc]:
                        seen[nr][nc] = True
                        stack.append((nr, nc))
            if not touches_border:
                closed += 1
    return closed
