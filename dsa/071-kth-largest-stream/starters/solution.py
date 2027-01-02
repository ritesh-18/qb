# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class KthLargest:  # L1, L2
    def __init__(self, k: int, nums: List[int] = None):
        pass

    def add(self, val: int) -> Optional[int]:
        raise NotImplementedError


class KthLargestWithRemove:  # L3
    def __init__(self, k: int, nums: List[int] = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, val: int) -> None:
        raise NotImplementedError

    def remove(self, val: int) -> bool:
        raise NotImplementedError

    def kth(self) -> Optional[int]:
        raise NotImplementedError
