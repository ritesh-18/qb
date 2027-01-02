# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def two_sum(nums: List[int], target: int) -> Optional[List[int]]:  # L1, L2
    """L1 (and L2: must be O(n)). Indices [i, j] with i < j, or None.
    """
    raise NotImplementedError


def two_sum_sorted(sorted: List[int], target: int) -> Optional[List[int]]:  # L2
    """L2: input is sorted ascending. O(1) extra space.
    """
    raise NotImplementedError


def two_sum_all_pairs(nums: List[int], target: int) -> List[List[int]]:  # L3
    """L3: every distinct value pair [a, b] with a <= b, sorted by a.
    """
    raise NotImplementedError


class TwoSumStream:  # L3
    """L3: numbers arrive one at a time.
    """
    def __init__(self):
        pass

    def add(self, n: int) -> None:
        raise NotImplementedError

    def find(self, target: int) -> bool:
        raise NotImplementedError
