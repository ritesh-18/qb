# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def split_row(line: str) -> List[str]:  # L1
    raise NotImplementedError


def parse_markdown_table(md: str) -> dict:  # L1, L2, L3
    """Returns Table = {'headers': List[str], 'rows': List[List[str]]}
    """
    raise NotImplementedError


def extract_tables(markdown: str) -> List[dict]:  # L1
    """Returns Table = {'headers': List[str], 'rows': List[List[str]]}
    """
    raise NotImplementedError


def unique_headers(headers: List[str]) -> List[str]:  # L2
    raise NotImplementedError


def serialize_rows(table: dict, opts: dict = None) -> List[str]:  # L2
    raise NotImplementedError


def to_markdown(headers: List[str], rows: List[List[str]]) -> str:  # L3
    raise NotImplementedError


def chunk_table(table: dict, opts: dict) -> List[dict]:  # L3
    """Returns TableChunk = {'text': str, 'rowStart': int, 'rowEnd': int}
    """
    raise NotImplementedError
