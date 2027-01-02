# Row-by-row backtracking; one queen per row, columns and both diagonals tracked.
# L1 solve_nqueens: O(n!) time, O(n) state. r + c is constant on a "/" diagonal, r - c on a "\" one.
# L2 total_nqueens: same search with bitmasks for the attacked columns/diagonals in the current row.
# L3 complete_queens: fixed queens claim their lines first; rows filled top-down with columns tried
#    in increasing order, so the first complete board found is the lexicographically smallest.


def _assert_size(n) -> None:
    if isinstance(n, bool) or not isinstance(n, (int, float)) or n != int(n) or n < 1:
        raise ValueError('n must be an integer >= 1')


def _render(cols: List[int]) -> List[str]:
    n = len(cols)
    return ['.' * c + 'Q' + '.' * (n - c - 1) for c in cols]


def solve_nqueens(n: float) -> List[List[str]]:
    _assert_size(n)
    n = int(n)
    out = []
    cols: List[int] = []
    used_col, used_diag, used_anti = set(), set(), set()

    def place(r: int) -> None:
        if r == n:
            out.append(_render(cols))
            return
        for c in range(n):
            if c in used_col or r + c in used_diag or r - c in used_anti:
                continue
            used_col.add(c); used_diag.add(r + c); used_anti.add(r - c)
            cols.append(c)
            place(r + 1)
            cols.pop()
            used_col.discard(c); used_diag.discard(r + c); used_anti.discard(r - c)

    place(0)
    return out


def total_nqueens(n: int) -> int:
    _assert_size(n)
    n = int(n)
    if n > 30:
        raise ValueError('n must be at most 30 for the bitmask version')
    full = (1 << n) - 1

    def go(cols: int, left: int, right: int) -> int:
        if cols == full:
            return 1
        count = 0
        free = full & ~(cols | left | right)
        while free:
            bit = free & -free  # lowest free column
            free ^= bit
            count += go(cols | bit, ((left | bit) << 1) & full, (right | bit) >> 1)
        return count

    return go(0, 0, 0)


def complete_queens(n: int, placed: List[int]) -> Optional[List[int]]:
    _assert_size(n)
    n = int(n)
    if len(placed) != n:
        raise ValueError(f'placed must have length {n}')
    for c in placed:
        if isinstance(c, bool) or not isinstance(c, (int, float)) or c != int(c) or not -1 <= c < n:
            raise ValueError(f'invalid column {c}')

    cols = [int(c) for c in placed]
    used_col, used_diag, used_anti = set(), set(), set()
    for r, c in enumerate(cols):
        if c == -1:
            continue
        if c in used_col or r + c in used_diag or r - c in used_anti:
            return None
        used_col.add(c); used_diag.add(r + c); used_anti.add(r - c)

    def fill(r: int) -> bool:
        if r == n:
            return True
        if placed[r] != -1:
            return fill(r + 1)
        for c in range(n):
            if c in used_col or r + c in used_diag or r - c in used_anti:
                continue
            used_col.add(c); used_diag.add(r + c); used_anti.add(r - c)
            cols[r] = c
            if fill(r + 1):
                return True
            used_col.discard(c); used_diag.discard(r + c); used_anti.discard(r - c)
        cols[r] = -1
        return False

    return cols if fill(0) else None
