# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def simple_stem(word: str) -> str:  # L3
    raise NotImplementedError


def tokenize(text: str, opts: dict = None) -> List[str]:  # L1, L3
    raise NotImplementedError


class BM25Index:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, doc: dict) -> None:
        raise NotImplementedError

    def search(self, query: str, k: int = 10) -> List[dict]:
        """Returns {'id': str, 'score': float}
        """
        raise NotImplementedError

    def remove(self, id: str) -> bool:
        raise NotImplementedError

    def update(self, doc: dict) -> None:
        raise NotImplementedError
