# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def top_kfrequent(nums: List[int], k: int) -> List[int]:  # L1, L2
    """L1 (L2: must scale to 200k). Highest count first; ties -> smaller value first.
    """
    raise NotImplementedError


def top_kfrequent_words(words: List[str], k: int) -> List[str]:  # L3
    """L3: highest count first; ties -> alphabetical (plain <).
    """
    raise NotImplementedError


class FrequencyTracker:  # L3
    """L3: live counts with top-k queries.
    """
    def __init__(self):
        pass

    def add(self, item: str) -> None:
        raise NotImplementedError

    def remove(self, item: str) -> bool:
        raise NotImplementedError

    def count(self, item: str) -> int:
        raise NotImplementedError

    def top(self, k: int) -> List[str]:
        raise NotImplementedError
