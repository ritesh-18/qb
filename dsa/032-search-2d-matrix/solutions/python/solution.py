# L1/L2: binary search the matrix as one sorted array of length m*n -- O(log(mn)).
# L3 II: staircase walk from the top-right corner -- O(m + n).
# L3 kth: binary search on the value, counting cells <= x with a staircase -- O((m + n) log range).


def locate(matrix: List[List[int]], target: int) -> Optional[List[int]]:
    m = len(matrix)
    n = len(matrix[0]) if m else 0
    lo, hi = 0, m * n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        r, c = divmod(mid, n)
        v = matrix[r][c]
        if v == target:
            return [r, c]
        if v < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return None


def search_matrix(matrix: List[List[int]], target: int) -> bool:
    return locate(matrix, target) is not None


def search_matrix_ii(matrix: List[List[int]], target: int) -> bool:
    if not matrix:
        return False
    r, c = 0, len(matrix[0]) - 1
    while r < len(matrix) and c >= 0:
        v = matrix[r][c]
        if v == target:
            return True
        if v > target:
            c -= 1  # the rest of this column is even larger
        else:
            r += 1  # the rest of this row is even smaller
    return False


def _count_less_or_equal(matrix: List[List[int]], x: int) -> int:
    r, c = len(matrix) - 1, 0
    count = 0
    while r >= 0 and c < len(matrix[0]):
        if matrix[r][c] <= x:
            count += r + 1  # this cell and everything above it
            c += 1
        else:
            r -= 1
    return count


def kth_smallest(matrix: List[List[int]], k: int) -> int:
    m = len(matrix)
    n = len(matrix[0]) if m else 0
    if not float(k).is_integer() or k < 1 or k > m * n:
        raise ValueError(f"k must be in 1..{m * n}")
    lo, hi = matrix[0][0], matrix[-1][-1]
    while lo < hi:  # smallest x with at least k cells <= x
        mid = (lo + hi) // 2
        if _count_less_or_equal(matrix, mid) >= k:
            hi = mid
        else:
            lo = mid + 1
    return lo
