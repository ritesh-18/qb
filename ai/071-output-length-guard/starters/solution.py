# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def truncate_at_sentence(text: str, max_chars: int) -> str:  # L1
    raise NotImplementedError


def strip_stop_sequences(text: str, stops: List[str]) -> dict:  # L2
    """Returns {'text': str, 'stopped': Optional[str]}
    """
    raise NotImplementedError


def fix_dangling_markdown(input: str) -> dict:  # L2
    """Returns {'text': str, 'fixes': List[str]}
    """
    raise NotImplementedError


def clean_output(text: str, opts: dict = None) -> dict:  # L2
    """Returns {'text': str, 'fixes': List[Any]}
    """
    raise NotImplementedError


def enforce_format(text: str, spec: Any) -> dict:  # L3
    """Returns {'ok': bool, 'text': str, 'fixes': List[str], 'problems': List[str]}
    """
    raise NotImplementedError
