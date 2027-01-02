# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def encode(strs: List[str]) -> str:  # L1, L2, L3
    """L1: '<length>#<string>' for each string, concatenated.
    """
    raise NotImplementedError


def decode(encoded: str) -> List[str]:  # L1, L2
    """L1 (L2: O(n), throws SyntaxError on malformed input).
    """
    raise NotImplementedError


class StreamDecoder:  # L3
    """L3: decodes data that arrives in arbitrary chunks.
    """
    def __init__(self):
        pass

    def push(self, chunk: str) -> List[str]:
        raise NotImplementedError

    def end(self) -> None:
        raise NotImplementedError
