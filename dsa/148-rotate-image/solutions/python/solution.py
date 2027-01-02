# L1: transpose across the main diagonal, then reverse each row. O(n^2) time, O(1) extra space.
# L2: k quarter turns reduce to k mod 4: 90 = transpose + mirror rows, 180 = reverse every row
#     and swap rows' contents top <-> bottom, 270 = mirror rows + transpose. Rows are edited
#     in place, never replaced. O(n^2) time, O(1) extra space.
# L3: a rectangular m x n matrix can't rotate in place; build the n x m result where
#     out[c][r] = matrix[m - 1 - r][c]. O(m * n).


def _check_square(matrix):
    n = len(matrix)
    if any(len(row) != n for row in matrix):
        raise ValueError("matrix must be n x n")


def _transpose(m):
    n = len(m)
    for i in range(n):
        for j in range(i + 1, n):
            m[i][j], m[j][i] = m[j][i], m[i][j]


def _reverse_rows(m):
    for row in m:
        row.reverse()


def rotate(matrix: List[List[Any]]) -> None:
    _check_square(matrix)
    _transpose(matrix)
    _reverse_rows(matrix)


def rotate_times(matrix: List[List[int]], k: float) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k):
        raise ValueError("k must be an integer")
    _check_square(matrix)
    turns = int(k) % 4  # Python's % is already non-negative
    if turns == 1:
        rotate(matrix)
    elif turns == 2:
        _reverse_rows(matrix)
        top, bottom = 0, len(matrix) - 1
        while top < bottom:
            # swap contents so the row objects themselves stay where they are
            a, b = matrix[top], matrix[bottom]
            for j in range(len(a)):
                a[j], b[j] = b[j], a[j]
            top += 1
            bottom -= 1
    elif turns == 3:  # 90 counter-clockwise
        _reverse_rows(matrix)
        _transpose(matrix)


def rotate_rect(matrix: List[List[int]]) -> List[List[int]]:
    if not matrix:
        return []
    n = len(matrix[0])
    if any(len(row) != n for row in matrix):
        raise ValueError("rows must all have the same length")
    return [list(col) for col in zip(*reversed(matrix))]
