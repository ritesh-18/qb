# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def init_random(points: List[List[float]], k: int, rng: Callable[[], int]) -> List[int]:  # L1
    raise NotImplementedError


def kmeans(points: List[List[float]], k: int, opts: dict) -> dict:  # L1, L2, L3
    """Returns KMeansResult = {'centroids': List[List[float]], 'labels': List[int], 'inertia': float, 'iterations': int, 'converged': bool}
    """
    raise NotImplementedError


def init_plus_plus(points: List[List[float]], k: int, rng: Callable[[], int]) -> List[int]:  # L2
    raise NotImplementedError


def silhouette_score(points: List[List[float]], labels: List[int]) -> float:  # L3
    raise NotImplementedError


def elbow_curve(points: List[List[float]], ks: List[int], opts: dict) -> List[dict]:  # L3
    """Returns ElbowPoint = {'k': int, 'inertia': float}
    """
    raise NotImplementedError


def choose_elbow(curve: List[dict]) -> int:  # L3
    raise NotImplementedError
