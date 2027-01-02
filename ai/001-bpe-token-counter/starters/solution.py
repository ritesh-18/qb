# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class BPETokenizer:  # L1, L2, L3
    def __init__(self, merges: List[List[int]]):
        pass

    @staticmethod
    def train(corpus: str, vocab_size: int) -> 'BPETokenizer':
        raise NotImplementedError

    @property
    def merges(self) -> List[List[int]]:
        raise NotImplementedError

    @property
    def vocab_size(self) -> int:
        raise NotImplementedError

    def encode(self, text: str) -> List[int]:
        raise NotImplementedError

    def decode(self, ids: List[int]) -> str:
        raise NotImplementedError

    def count(self, text: str) -> int:
        raise NotImplementedError

    def count_messages(self, messages: List[dict]) -> int:
        raise NotImplementedError

    def fit_to_budget(self, messages: List[dict], max_tokens: int) -> List[dict]:
        """Returns {'role': str, 'content': str}
        """
        raise NotImplementedError

    def cache_stats(self) -> dict:
        """Returns {'hits': int, 'misses': int}
        """
        raise NotImplementedError
