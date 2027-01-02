# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def k_closest(points: List[List[int]], k: int) -> List[List[int]]:  # L1, L2
    raise NotImplementedError


class KClosestTracker:  # L3
    def __init__(self, k: int, origin: List[int] = None):
        pass

    def add(self, p: List[int]) -> None:
        raise NotImplementedError

    def closest(self) -> List[List[int]]:
        raise NotImplementedError
