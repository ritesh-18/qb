# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def find_all(text: str, pattern: str) -> List[int]:  # L1, L2, L3
    raise NotImplementedError


def prefix_function(s: str) -> List[int]:  # L2
    raise NotImplementedError


class StreamMatcher:  # L3
    def __init__(self, pattern: str):
        pass

    def push(self, ch: str) -> bool:
        raise NotImplementedError

    @property
    def count(self) -> int:
        raise NotImplementedError

    def reset(self) -> None:
        raise NotImplementedError
