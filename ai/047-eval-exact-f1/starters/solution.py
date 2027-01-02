# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def normalize_answer(s: str) -> str:  # L1
    raise NotImplementedError


def exact_match(prediction: str, gold: Any) -> str:  # L1, L3
    raise NotImplementedError


def f1_score(prediction: str, gold: Any) -> float:  # L2
    raise NotImplementedError


def evaluate(examples: List[dict], opts: dict) -> dict:  # L3
    """Returns EvalReport = {'overall': dict, 'byCategory': Dict[str, dict]}
    """
    raise NotImplementedError
