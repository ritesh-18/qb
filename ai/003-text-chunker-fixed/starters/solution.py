# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def chunk_by_chars(text: str, size: int, overlap: int) -> List[str]:  # L1
    raise NotImplementedError


def chunk_spans(text: str, opts: dict) -> List[dict]:  # L3
    """Returns {'text': str, 'start': int, 'end': int}
    """
    raise NotImplementedError


def chunk_by_tokens(text: str, opts: dict) -> List[str]:  # L2
    raise NotImplementedError


def chunk_id(doc_id: str, text: str, occurrence: int) -> str:  # L3
    raise NotImplementedError


def chunk_document(doc_id: str, text: str, opts: dict) -> List[dict]:  # L3
    """Returns {'id': str, 'docId': str, 'index': int, 'text': str, 'start': int, 'end': int, 'tokenCount': int}
    """
    raise NotImplementedError


def chunks_for_range(chunks: List[dict], start: int, end: int) -> List[str]:  # L3
    raise NotImplementedError
