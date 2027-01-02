# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def detect(text: str, types: List[str] = None) -> List[dict]:  # L2
    """Returns {'type': str, 'value': str, 'start': int, 'end': int}
    """
    raise NotImplementedError


def redact(text: str, opts: dict = None) -> dict:  # L1, L2
    """Returns {'text': str, 'found': List[dict]}
    """
    raise NotImplementedError


def luhn_valid(input: str) -> bool:  # L2
    raise NotImplementedError


class PiiVault:  # L3
    def __init__(self):
        pass

    def tokenize(self, text: str, opts: dict = None) -> str:
        raise NotImplementedError

    def restore(self, text: str) -> str:
        raise NotImplementedError

    def mappings(self) -> List[dict]:
        """Returns {'token': str, 'type': str, 'value': str}
        """
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError

    def clear(self) -> None:
        raise NotImplementedError
