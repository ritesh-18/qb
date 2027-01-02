# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L2, L3 are TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class Reranker:  # L1, L2, L3
    def __init__(self, scorer: Callable[[str, List[str]], List[int]], opts: dict = None):
        pass

    def rerank(self, query: str, candidates: List[dict], top_n: int = None) -> List[Any]:
        raise NotImplementedError

    def rerank_with_fallback(self, query: str, candidates: List[dict], top_n: int = None) -> dict:
        """Returns {'items': List[Any], 'fallback': bool, 'reason': str}
        """
        raise NotImplementedError

    def cache_stats(self) -> dict:
        """Returns {'hits': int, 'misses': int}
        """
        raise NotImplementedError
