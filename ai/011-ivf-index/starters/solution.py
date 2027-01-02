# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def l2sq(a: List[int], b: List[int]) -> int:  # L3
    raise NotImplementedError


def nearest(v: List[float], centroids: List[List[float]]) -> int:  # L1, L3
    raise NotImplementedError


def k_means(vectors: List[List[float]], k: int, opts: dict) -> dict:  # L1
    """Returns {'centroids': List[List[float]], 'assignments': List[int], 'iterations': int, 'inertia': float}
    """
    raise NotImplementedError


class IVFIndex:  # L2, L3
    def __init__(self, opts: dict):
        pass

    @property
    def trained(self) -> bool:
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError

    def train(self, vectors: List[List[float]]) -> None:
        raise NotImplementedError

    def add(self, id: str, vector: List[float]) -> None:
        raise NotImplementedError

    def search(self, query: List[float], k: int, nprobe: int = 1) -> List[dict]:
        """Returns {'id': str, 'distance': float}
        """
        raise NotImplementedError

    def list_sizes(self) -> List[int]:
        raise NotImplementedError

    def stats(self) -> dict:
        """Returns {'scanned': int}
        """
        raise NotImplementedError

    def reset_stats(self) -> None:
        raise NotImplementedError

    def drift_ratio(self) -> float:
        raise NotImplementedError

    def needs_rebuild(self, threshold: int = 1.5) -> bool:
        raise NotImplementedError

    def rebuild(self) -> None:
        raise NotImplementedError

    # The tests read self.nlist (int).


def brute_force(data: List[dict], query: List[float], k: int) -> List[dict]:  # L2
    """Returns {'id': str, 'distance': float}
    """
    raise NotImplementedError


def evaluate(index: 'IVFIndex', data: List[dict], queries: List[List[float]], k: int, nprobe_values: List[int]) -> List[dict]:  # L3
    """Returns {'nprobe': int, 'recall': float, 'avgScanned': float}
    """
    raise NotImplementedError
