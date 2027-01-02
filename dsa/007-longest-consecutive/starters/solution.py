# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def longest_consecutive(nums: List[int]) -> int:  # L1, L2
    """L1 (L2: O(n), even with many duplicates).
    """
    raise NotImplementedError


def longest_consecutive_run(nums: List[int]) -> List[int]:  # L3
    """L3: the longest run's values ascending; ties -> smallest start.
    """
    raise NotImplementedError


class ConsecutiveTracker:  # L3
    """L3: numbers arrive one at a time.
    """
    def __init__(self):
        pass

    def add(self, x: int) -> None:
        raise NotImplementedError

    def longest(self) -> int:
        raise NotImplementedError
