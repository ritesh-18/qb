# Backtracking with bitmasks and the minimum-remaining-values heuristic: always branch on the
# empty cell with the fewest candidates. Bit d-1 of a mask means digit d is used.
# L1/L2 solve_sudoku: fills the board in place and returns True, or returns False and leaves it untouched.
# L3 count_solutions: same search, counting solutions and stopping once `limit` are found.

ALL = 0x1FF


def _box(r: int, c: int) -> int:
    return (r // 3) * 3 + c // 3


def _parse(board: List[List[str]]):
    """Returns (grid, rows, cols, boxes), or None if two givens clash."""
    if len(board) != 9 or any(len(row) != 9 for row in board):
        raise ValueError('board must be 9 x 9')
    for row in board:
        for ch in row:
            if ch != '.' and not (isinstance(ch, str) and len(ch) == 1 and '1' <= ch <= '9'):
                raise ValueError(f'invalid cell {ch!r}')
    grid = [0] * 81
    rows, cols, boxes = [0] * 9, [0] * 9, [0] * 9
    for r in range(9):
        for c in range(9):
            ch = board[r][c]
            if ch == '.':
                continue
            d = int(ch)
            bit = 1 << (d - 1)
            b = _box(r, c)
            if (rows[r] | cols[c] | boxes[b]) & bit:
                return None
            rows[r] |= bit
            cols[c] |= bit
            boxes[b] |= bit
            grid[r * 9 + c] = d
    return grid, rows, cols, boxes


def _search(state, on_solution: Callable[[], bool]) -> bool:
    """DFS; calls on_solution for each full grid and stops as soon as it returns True."""
    grid, rows, cols, boxes = state
    best, best_mask, best_count = -1, 0, 10
    for i in range(81):
        if grid[i]:
            continue
        r, c = divmod(i, 9)
        mask = ALL & ~(rows[r] | cols[c] | boxes[_box(r, c)])
        count = bin(mask).count('1')
        if count < best_count:
            best, best_mask, best_count = i, mask, count
            if count <= 1:
                break  # can't do better than a forced (or dead) cell
    if best == -1:
        return on_solution()  # no empty cells left
    if best_count == 0:
        return False

    r, c = divmod(best, 9)
    b = _box(r, c)
    mask = best_mask
    while mask:
        bit = mask & -mask
        mask ^= bit
        rows[r] |= bit
        cols[c] |= bit
        boxes[b] |= bit
        grid[best] = bit.bit_length()
        if _search(state, on_solution):
            return True
        rows[r] &= ~bit
        cols[c] &= ~bit
        boxes[b] &= ~bit
        grid[best] = 0
    return False


def solve_sudoku(board: List[List[str]]) -> bool:
    state = _parse(board)
    if state is None or not _search(state, lambda: True):
        return False
    grid = state[0]
    for i in range(81):
        board[i // 9][i % 9] = str(grid[i])
    return True


def count_solutions(board: List[List[str]], limit: float = 2) -> int:
    if isinstance(limit, bool) or not isinstance(limit, (int, float)) or limit != int(limit) or limit < 1:
        raise ValueError('limit must be an integer >= 1')
    state = _parse(board)
    if state is None:
        return 0
    count = 0

    def on_solution() -> bool:
        nonlocal count
        count += 1
        return count >= limit

    _search(state, on_solution)
    return count
