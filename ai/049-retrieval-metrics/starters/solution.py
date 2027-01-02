# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def recall_at_k(retrieved: List[str], relevant: Any, k: int) -> float:  # L1
    raise NotImplementedError


def precision_at_k(retrieved: List[str], relevant: Any, k: int) -> float:  # L1
    raise NotImplementedError


def reciprocal_rank(retrieved: List[str], relevant: Any, k: int = float('inf')) -> float:  # L2
    raise NotImplementedError


def ndcg_at_k(retrieved: List[str], relevant: Any, k: int) -> float:  # L2
    raise NotImplementedError


def evaluate_retriever(dataset: List[dict], retrieve: Callable[[str], List[str]], k: int) -> dict:  # L3
    """Returns EvalResult = {'k': int, 'perQuery': List[dict], 'mean': Dict[str, float], 'skipped': List[str]}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def compare_systems(a: dict, b: dict, metric: str, epsilon: int = 1e-9) -> dict:  # L3
    """Returns Comparison = {'metric': str, 'wins': List[str], 'losses': List[str], 'ties': List[str], 'meanDelta': float, 'diffs': List[dict]}
    """
    raise NotImplementedError
