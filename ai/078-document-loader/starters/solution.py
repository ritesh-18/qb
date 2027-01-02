# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def normalize_text(s: str) -> str:  # L1
    raise NotImplementedError


def load_text(id: str, raw: str) -> dict:  # L1
    """Returns Doc = {'id': str, 'text': str, 'metadata': Dict[str, Any]}
    """
    raise NotImplementedError


def parse_front_matter(raw: str) -> dict:  # L1
    """Returns {'data': Dict[str, Any], 'body': str}
    """
    raise NotImplementedError


def load_markdown(id: str, raw: str) -> dict:  # L1
    """Returns Doc = {'id': str, 'text': str, 'metadata': Dict[str, Any]}
    """
    raise NotImplementedError


def decode_entities(s: str) -> str:  # L2
    raise NotImplementedError


def html_to_text(html: str) -> str:  # L2
    raise NotImplementedError


def load_html(id: str, html: str) -> dict:  # L2
    """Returns Doc = {'id': str, 'text': str, 'metadata': Dict[str, Any]}
    """
    raise NotImplementedError


def load_pdf_pages(id: str, pages: List[dict]) -> dict:  # L3
    """Returns PdfDoc = {'pageSpans': List[dict]}
    """
    raise NotImplementedError


def page_at(doc: dict, offset: int) -> int:  # L3
    raise NotImplementedError
