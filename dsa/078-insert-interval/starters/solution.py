# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def insert(intervals: List[List[int]], new_interval: List[int]) -> List[List[int]]:  # L1, L2
    raise NotImplementedError


def insert_many(intervals: List[List[int]], new_intervals: List[List[int]]) -> List[List[int]]:  # L2
    raise NotImplementedError


class RangeModule:  # L3
    def __init__(self):
        pass

    def add_range(self, left: int, right: int) -> None:
        raise NotImplementedError

    def remove_range(self, left: int, right: int) -> None:
        raise NotImplementedError

    def query_range(self, left: int, right: int) -> bool:
        raise NotImplementedError

    def ranges(self) -> List[List[int]]:
        raise NotImplementedError
