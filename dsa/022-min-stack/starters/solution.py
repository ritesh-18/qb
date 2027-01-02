# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class MinStack:  # L1, L2
    def __init__(self):
        pass

    def push(self, x: int) -> None:
        raise NotImplementedError

    def pop(self) -> int:
        raise NotImplementedError

    def top(self) -> int:
        raise NotImplementedError

    def get_min(self) -> int:
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError


class MinQueue:  # L3
    def __init__(self):
        pass

    def enqueue(self, x: int) -> None:
        raise NotImplementedError

    def dequeue(self) -> int:
        raise NotImplementedError

    def front(self) -> int:
        raise NotImplementedError

    def get_min(self) -> int:
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError
