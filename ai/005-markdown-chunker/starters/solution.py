# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def split_by_headings(md: str) -> List[dict]:  # L1
    """Returns {'heading': Optional[str], 'level': int, 'path': List[str], 'content': str}
    """
    raise NotImplementedError


def split_content(content: str, max_chars: int) -> List[str]:  # L2
    raise NotImplementedError


def chunk_markdown(md: str, opts: dict) -> List[dict]:  # L2
    """Returns {'heading': Optional[str], 'level': int, 'path': List[str], 'text': str, 'part': int, 'totalParts': int}
    """
    raise NotImplementedError


def slugify(text: str) -> str:  # L3
    raise NotImplementedError


def build_index(md: str, opts: dict) -> dict:  # L3
    """Returns {'title': str, 'toc': List[dict], 'chunks': List[Any]}
    """
    raise NotImplementedError
