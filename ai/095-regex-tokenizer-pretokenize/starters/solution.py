# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def split_basic(text: str) -> List[str]:  # L1
    raise NotImplementedError


def classify(chunk: str) -> str:  # L1
    raise NotImplementedError


def split_gpt(text: str) -> List[str]:  # L2
    raise NotImplementedError


class ChunkEncoder:  # L3
    def __init__(self, vocab: List[str], opts: dict = None):
        pass

    def encode_chunk(self, chunk: str) -> List[int]:
        raise NotImplementedError

    def encode(self, text: str) -> List[int]:
        raise NotImplementedError

    def count(self, text: str) -> int:
        raise NotImplementedError

    def decode(self, ids: List[int]) -> str:
        raise NotImplementedError

    def cache_stats(self) -> dict:
        """Returns {'hits': int, 'misses': int, 'size': int}
        """
        raise NotImplementedError
