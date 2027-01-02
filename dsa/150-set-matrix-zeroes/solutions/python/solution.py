# L1/L2: O(1) extra space. Row 0 and column 0 act as markers for which rows and columns
#        to zero; two flags remember whether row 0 / column 0 held a zero themselves.
#        O(rows * cols) time.
# L3: one Game of Life step in place. Bit 0 keeps the current state and bit 1 collects the
#     next state, so neighbours still read old values; a final pass shifts right by one.
#     O(rows * cols) time, O(1) extra space.


def _check_rectangular(matrix):
    cols = len(matrix[0]) if matrix else 0
    if any(len(row) != cols for row in matrix):
        raise ValueError("rows must all have the same length")
    return cols


def set_zeroes(matrix: List[List[int]]) -> None:
    rows, cols = len(matrix), _check_rectangular(matrix)
    if rows == 0 or cols == 0:
        return
    first = matrix[0]
    first_row_zero = any(v == 0 for v in first)
    first_col_zero = any(row[0] == 0 for row in matrix)

    # 1. Mark: a zero at (r, c) zeroes first[c] and row[0].
    for r in range(1, rows):
        row = matrix[r]
        for c in range(1, cols):
            if row[c] == 0:
                first[c] = 0
                row[0] = 0
    # 2. Zero the inner cells from the markers.
    for r in range(1, rows):
        row = matrix[r]
        row_marked = row[0] == 0
        for c in range(1, cols):
            if row_marked or first[c] == 0:
                row[c] = 0
    # 3. Finally the marker row and column themselves.
    if first_row_zero:
        for c in range(cols):
            first[c] = 0
    if first_col_zero:
        for row in matrix:
            row[0] = 0


def game_of_life(board: List[List[int]]) -> None:
    rows, cols = len(board), _check_rectangular(board)
    for row in board:
        for v in row:
            if isinstance(v, bool) or v not in (0, 1):
                raise ValueError("cells must be 0 or 1")
    for r in range(rows):
        for c in range(cols):
            live = 0
            for nr in range(max(r - 1, 0), min(r + 2, rows)):
                for nc in range(max(c - 1, 0), min(c + 2, cols)):
                    live += board[nr][nc] & 1
            alive = board[r][c] & 1
            live -= alive  # the loop counted the cell itself
            if live == 3 or (alive and live == 2):
                board[r][c] |= 2
    for row in board:
        for c in range(cols):
            row[c] >>= 1
