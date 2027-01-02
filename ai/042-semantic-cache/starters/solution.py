# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def normalize_prompt(prompt: str) -> str:  # L1
    raise NotImplementedError


def cosine_similarity(a: List[int], b: List[int]) -> int:  # L2
    raise NotImplementedError


class SemanticCache:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def get(self, prompt: str, model: str) -> Optional[str]:
        raise NotImplementedError

    def set(self, prompt: str, model: str, response: str, meta: dict = None) -> bool:
        """Returns True if stored. L3 adds the rules for refusing to store.
        """
        raise NotImplementedError

    def lookup(self, prompt: str, model: str) -> Optional[dict]:
        """Returns LookupResult = {'response': str, 'kind': str, 'similarity': float}
        """
        raise NotImplementedError

    def stats(self) -> dict:
        """Returns CacheStats = {'hits': int, 'exactHits': int, 'semanticHits': int, 'misses': int, 'rejected': int, 'hitRate': float}
        """
        raise NotImplementedError
