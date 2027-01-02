# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def pack(chunks: List[dict], budget: int, opts: dict) -> dict:  # L1, L2, L3
    """Returns {'chunks': List[dict], 'usedTokens': int, 'dropped': List[str]}
    """
    raise NotImplementedError


def build_context(chunks: List[dict], budget: int, opts: dict) -> dict:  # L3
    """Returns {'text': str, 'citations': Dict[str, dict], 'usedTokens': int}
    """
    raise NotImplementedError


def resolve_citations(answer: str, citations: Dict[str, dict]) -> dict:  # L3
    """Returns {'cited': List[dict], 'sources': List[str], 'unknown': List[int]}
    """
    raise NotImplementedError
