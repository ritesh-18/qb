# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def extract_entities(text: str, opts: dict = None) -> List[dict]:  # L1, L2, L3
    """Returns Entity = {'type': str, 'text': str, 'start': int, 'end': int, 'normalized': Any, 'confidence': float}
    """
    raise NotImplementedError


def normalize_date(raw: str) -> Optional[str]:  # L2
    raise NotImplementedError


def parse_amount(raw: str) -> Optional[dict]:  # L2
    """Returns Money = {'currency': str, 'value': float}
    """
    raise NotImplementedError


def highlight(text: str, entities: List[dict], render: Callable[[dict], str] = None) -> str:  # L3
    raise NotImplementedError
