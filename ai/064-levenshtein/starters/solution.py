# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def levenshtein(a: str, b: str) -> int:  # L1, L2, L3
    raise NotImplementedError


def damerau_levenshtein(a: str, b: str) -> int:  # L2
    raise NotImplementedError


def similarity(a: str, b: str, opts: dict = None) -> float:  # L2
    raise NotImplementedError


def bounded_levenshtein(a: str, b: str, max_distance: int) -> Optional[int]:  # L3
    raise NotImplementedError


def fuzzy_match(query: str, candidates: List[str], opts: dict) -> List[dict]:  # L3
    """Returns {'candidate': str, 'index': int, 'distance': int}
    """
    raise NotImplementedError
