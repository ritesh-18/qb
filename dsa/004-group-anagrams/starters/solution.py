# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def group_anagrams(words: List[str]) -> List[List[str]]:  # L1, L2
    """L1: groups in order of first appearance; words keep input order.
    """
    raise NotImplementedError


def anagram_key(word: str) -> str:  # L2
    """L2: 26 letter counts joined by ','.
    """
    raise NotImplementedError


class AnagramIndex:  # L3
    """L3: a live index of words grouped by anagram class.
    """
    def __init__(self):
        pass

    def add(self, word: str) -> None:
        raise NotImplementedError

    def remove(self, word: str) -> bool:
        raise NotImplementedError

    def anagrams_of(self, word: str) -> List[str]:
        raise NotImplementedError

    @property
    def group_count(self) -> int:
        raise NotImplementedError
