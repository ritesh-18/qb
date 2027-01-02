# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def dot(a: List[float], b: List[float]) -> int:  # L1
    raise NotImplementedError


def norm(a: List[float]) -> int:  # L1
    raise NotImplementedError


def cosine(a: List[float], b: List[float]) -> float:  # L1, L2, L3
    raise NotImplementedError


def normalize(a: List[float]) -> List[float]:  # L1
    raise NotImplementedError


class VectorMatrix:  # L2, L3
    def __init__(self, dim: int, capacity: int = 16):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, v: List[float]) -> int:
        raise NotImplementedError

    def row(self, i: int) -> 'Float32Array':
        raise NotImplementedError

    def top_k(self, query: List[float], k: int) -> List[dict]:
        """Returns {'index': int, 'score': float}
        """
        raise NotImplementedError

    def top_kbatch(self, queries: List[List[float]], k: int) -> List[List[dict]]:
        """Returns {'index': int, 'score': float}
        """
        raise NotImplementedError

    def bytes(self) -> int:
        raise NotImplementedError

    # The tests read self.dim (int).


def quantize_int8(v: List[float]) -> dict:  # L3
    """Returns {'data': 'Int8Array', 'scale': float}
    """
    raise NotImplementedError


def dequantize(q: dict) -> 'Float32Array':  # L3
    raise NotImplementedError


class Int8Matrix:  # L3
    def __init__(self, dim: int):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, v: List[float]) -> int:
        raise NotImplementedError

    def top_k(self, query: List[float], k: int) -> List[dict]:
        """Returns {'index': int, 'score': float}
        """
        raise NotImplementedError

    def bytes(self) -> int:
        raise NotImplementedError

    # The tests read self.dim (int).


def recall_at_k(truth: List[List[int]], approx: List[List[int]]) -> float:  # L3
    raise NotImplementedError
