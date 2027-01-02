# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def matmul(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:  # L1, L3
    raise NotImplementedError


def transpose(a: List[List[float]]) -> List[List[float]]:  # L1
    raise NotImplementedError


def softmax_rows(m: List[List[float]]) -> List[List[float]]:  # L1
    raise NotImplementedError


def attention(q: List[List[float]], k: List[List[float]], v: List[List[float]], opts: dict = None) -> dict:  # L1, L2, L3
    """Returns AttentionResult = {'output': List[List[float]], 'weights': List[List[float]]}
    """
    raise NotImplementedError


def causal_mask(nq: int, nk: int = None) -> List[List[bool]]:  # L2
    raise NotImplementedError


def split_heads(m: List[List[float]], num_heads: int) -> List[List[List[float]]]:  # L3
    raise NotImplementedError


def concat_heads(heads: List[List[List[float]]]) -> List[List[float]]:  # L3
    raise NotImplementedError


def multi_head_attention(x: List[List[float]], w: dict, num_heads: int, opts: dict = None) -> dict:  # L3
    """Returns MultiHeadResult = {'output': List[List[float]], 'weights': List[List[List[float]]]}
    """
    raise NotImplementedError
