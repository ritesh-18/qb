# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def tokenize(s: str) -> List[str]:  # L1
    raise NotImplementedError


def lcs_length(a: List[str], b: List[str]) -> int:  # L1
    raise NotImplementedError


def rouge_l(candidate: str, reference: str) -> dict:  # L1
    """Returns RougeScore = {'precision': float, 'recall': float, 'f1': float}
    """
    raise NotImplementedError


def bleu(candidate: str, references: List[str], opts: dict = None) -> float:  # L2, L3
    raise NotImplementedError


def corpus_bleu(pairs: List[dict], opts: dict = None) -> float:  # L3
    raise NotImplementedError
