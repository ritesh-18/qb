# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def softmax(logits: List[float]) -> List[float]:  # L1, L2
    raise NotImplementedError


def argmax(xs: List[int]) -> int:  # L1
    raise NotImplementedError


def mulberry32(seed: int) -> Callable[[], int]:  # L2
    raise NotImplementedError


def filter_logits(logits: List[float], opts: dict = None) -> List[float]:  # L2
    raise NotImplementedError


def sample(logits: List[float], opts: dict, rng: Callable[[], int]) -> int:  # L2, L3
    raise NotImplementedError


def apply_penalties(logits: List[float], opts: dict) -> List[float]:  # L3
    raise NotImplementedError
