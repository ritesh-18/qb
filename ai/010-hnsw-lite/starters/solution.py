# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def l2sq(a: List[float], b: List[int]) -> float:  # L1, L3
    raise NotImplementedError


class NSW:  # L1
    def __init__(self, opts: dict = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, id: str, vector: List[float]) -> None:
        raise NotImplementedError

    def greedy_search(self, query: List[float]) -> Optional[dict]:
        """Returns {'id': str, 'distance': float}
        """
        raise NotImplementedError

    def search(self, query: List[float], k: int, ef: int = None) -> List[dict]:
        """Returns {'id': str, 'distance': float}
        """
        raise NotImplementedError

    def neighbors(self, id: str, level: int = 0) -> List[str]:
        raise NotImplementedError

    def stats(self) -> dict:
        """Returns {'distanceComputations': int}
        """
        raise NotImplementedError

    def reset_stats(self) -> None:
        raise NotImplementedError


class HNSW:  # L2, L3
    def __init__(self, opts: dict):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    @property
    def max_level(self) -> int:
        raise NotImplementedError

    def level_of(self, id: str) -> int:
        raise NotImplementedError

    def add(self, id: str, vector: List[float]) -> None:
        raise NotImplementedError

    def search(self, query: List[float], k: int, ef_search: int = None) -> List[dict]:
        """Returns {'id': str, 'distance': float}
        """
        raise NotImplementedError

    def neighbors(self, id: str, level: int = 0) -> List[str]:
        raise NotImplementedError

    def stats(self) -> dict:
        """Returns {'distanceComputations': int}
        """
        raise NotImplementedError

    def reset_stats(self) -> None:
        raise NotImplementedError


def brute_force(data: List[dict], query: List[float], k: int) -> List[dict]:  # L3
    """Returns {'id': str, 'distance': float}
    """
    raise NotImplementedError


def recall_at(index: dict, data: List[dict], queries: List[List[float]], k: int, ef: int) -> int:  # L1, L2
    raise NotImplementedError


def sweep_ef(index: 'HNSW', data: List[dict], queries: List[List[float]], k: int, ef_values: List[int]) -> List[dict]:  # L3
    """Returns {'ef': int, 'recall': float, 'avgDistanceComputations': float}
    """
    raise NotImplementedError


def tune_ef(index: 'HNSW', data: List[dict], queries: List[List[float]], k: int, target_recall: float, ef_values: List[int]) -> Optional[dict]:  # L3
    """Returns {'ef': int, 'recall': float, 'avgDistanceComputations': float}
    """
    raise NotImplementedError
