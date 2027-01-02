# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: BOS, EOS (define them yourself if you need them).


class NGramModel:  # L1, L2, L3
    def __init__(self, order: int = 2, opts: dict = None):
        pass

    def train(self, sentences: List[List[str]]) -> None:
        raise NotImplementedError

    def count(self, context: List[str], word: str) -> int:
        raise NotImplementedError

    def context_count(self, context: List[str]) -> int:
        raise NotImplementedError

    def prob(self, context: List[str], word: str) -> float:
        raise NotImplementedError

    @property
    def vocab_size(self) -> int:
        raise NotImplementedError

    def perplexity(self, sentences: List[List[str]]) -> float:
        raise NotImplementedError

    def next_counts(self, context: List[str]) -> dict:
        """Returns {'contextUsed': List[str], 'counts': Dict[str, int]}
        """
        raise NotImplementedError

    def generate(self, opts: dict) -> List[str]:
        raise NotImplementedError

    # The tests read self.order (int).

    # The tests read self.k (float).
