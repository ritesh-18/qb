# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def fnv1a64(s: str) -> int:  # L1
    raise NotImplementedError


def tokenize(text: str) -> List[str]:  # L1
    raise NotImplementedError


def simhash(text: str) -> int:  # L1, L2, L3
    raise NotImplementedError


def hamming_distance(a: int, b: int) -> int:  # L2
    raise NotImplementedError


def is_near_duplicate(a: int, b: int, max_distance: int = 3) -> bool:  # L2
    raise NotImplementedError


class SimHashIndex:  # L3
    def __init__(self, max_distance: int = 3, blocks: int = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    @property
    def last_query_candidates(self) -> int:
        raise NotImplementedError

    def add(self, id: str, hash: int) -> None:
        raise NotImplementedError

    def query(self, hash: int) -> List[dict]:
        """Returns {'id': str, 'distance': int}
        """
        raise NotImplementedError

    # The tests read self.maxDistance (int).

    # The tests read self.blocks (int).
