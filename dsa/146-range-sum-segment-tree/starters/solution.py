# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class NumArray:  # L1, L2
    def __init__(self, nums: List[int]):
        pass

    @property
    def length(self) -> int:
        raise NotImplementedError

    def update(self, index: int, val: int) -> None:
        raise NotImplementedError

    def sum_range(self, left: int, right: int) -> int:
        raise NotImplementedError


class RangeAddSum:  # L3
    def __init__(self, nums: List[int]):
        pass

    def add_range(self, left: int, right: int, delta: int) -> None:
        raise NotImplementedError

    def sum_range(self, left: int, right: int) -> int:
        raise NotImplementedError

    def get(self, index: int) -> int:
        raise NotImplementedError
