# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class Trie:  # L1, L2, L3
    def __init__(self):
        pass

    def insert(self, word: str) -> None:
        raise NotImplementedError

    def search(self, word: str) -> bool:
        raise NotImplementedError

    def starts_with(self, prefix: str) -> bool:
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError

    def count_words_equal_to(self, word: str) -> int:
        raise NotImplementedError

    def count_words_starting_with(self, prefix: str) -> int:
        raise NotImplementedError

    def erase(self, word: str) -> bool:
        raise NotImplementedError

    def suggest(self, prefix: str, k: int) -> List[str]:
        raise NotImplementedError

    def match_pattern(self, pattern: str) -> bool:
        raise NotImplementedError
