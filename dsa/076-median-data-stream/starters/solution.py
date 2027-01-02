# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class MedianFinder:  # L1, L2
    def __init__(self):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add_num(self, num: int) -> None:
        raise NotImplementedError

    def find_median(self) -> float:
        raise NotImplementedError


def median_sliding_window(nums: List[int], k: int) -> List[float]:  # L3
    raise NotImplementedError
