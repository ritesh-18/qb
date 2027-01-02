# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def search_matrix(matrix: List[List[int]], target: int) -> bool:  # L1, L2
    """L1 (and L2: must be O(log(m*n))). Matrix rows are sorted and each row starts after the previous one ends.
    """
    raise NotImplementedError


def locate(matrix: List[List[int]], target: int) -> Optional[List[int]]:  # L2
    """L2. [row, col] of the target, or None.
    """
    raise NotImplementedError


def search_matrix_ii(matrix: List[List[int]], target: int) -> bool:  # L3
    """L3. Rows sorted left to right, columns sorted top to bottom. O(m + n).
    """
    raise NotImplementedError


def kth_smallest(matrix: List[List[int]], k: int) -> int:  # L3
    """L3. k-th smallest value (1-based) in a row- and column-sorted matrix. RangeError for a bad k.
    """
    raise NotImplementedError
