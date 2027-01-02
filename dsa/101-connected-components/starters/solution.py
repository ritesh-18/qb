# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def count_components(n: int, edges: List[List[int]]) -> int:  # L1, L2
    """L1 (and L2: must handle n = 200,000 without recursion).
    """
    raise NotImplementedError


class UnionFind:  # L2
    def __init__(self, n: int):
        pass

    def find(self, x: int) -> int:
        raise NotImplementedError

    def union(self, a: int, b: int) -> bool:
        raise NotImplementedError

    def connected(self, a: int, b: int) -> bool:
        raise NotImplementedError

    @property
    def count(self) -> int:
        raise NotImplementedError


def components_after_each(n: int, edges: List[List[int]]) -> List[int]:  # L3
    raise NotImplementedError
