# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def greedy_decode(model: Callable[[List[int]], List[int]], prompt: List[int], opts: dict) -> List[int]:  # L1, L2, L3
    raise NotImplementedError


def beam_search(model: Callable[[List[int]], List[int]], prompt: List[int], opts: dict) -> List[dict]:  # L2, L3
    """Returns Hypothesis = {'tokens': List[int], 'logProb': float, 'length': int, 'score': float, 'finished': bool}
    """
    raise NotImplementedError
