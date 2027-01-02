# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def create_rng(seed: int) -> Callable[[], int]:
    """Seeded PRNG returning floats in [0, 1). Use it to initialise power iteration (L3).
    """
    raise NotImplementedError


def tokenize(text: str) -> List[str]:  # L1
    raise NotImplementedError


def cosine(a: List[float], b: List[int]) -> int:  # L3
    raise NotImplementedError


def top_singular(matrix: List[List[float]], k: int, opts: dict = None) -> dict:  # L3
    """Returns {'values': List[float], 'U': List[List[float]], 'V': List[List[float]]}
    """
    raise NotImplementedError


def analogy(vectors: Dict[str, List[int]], a: str, b: str, c: str, k: int = 1) -> List[str]:  # L3
    raise NotImplementedError


class CooccurrenceModel:  # L1, L2, L3
    def __init__(self):
        pass

    @staticmethod
    def from_text(text: str, opts: dict) -> 'CooccurrenceModel':
        raise NotImplementedError

    def index_of(self, word: str) -> int:
        raise NotImplementedError

    def count(self, a: str, b: str) -> int:
        raise NotImplementedError

    def matrix(self) -> List[List[float]]:
        raise NotImplementedError

    def ppmi(self, opts: dict = None) -> List[List[float]]:
        raise NotImplementedError

    def embed(self, dim: int, opts: dict = None) -> None:
        raise NotImplementedError

    def vector(self, word: str) -> List[float]:
        raise NotImplementedError

    def vectors_map(self) -> Dict[str, List[int]]:
        raise NotImplementedError

    def similarity(self, a: str, b: str) -> float:
        raise NotImplementedError

    def most_similar(self, word: str, k: int) -> List[dict]:
        """Returns {'word': str, 'score': float}
        """
        raise NotImplementedError

    # The tests read self.vocab (List[str]).
