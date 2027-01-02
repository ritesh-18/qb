# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: DEFAULT_ABBREVIATIONS (define them yourself if you need them).


class SentenceSplitter:  # L2, L3
    def __init__(self, opts: dict = None):
        pass

    def split(self, text: str) -> List[str]:
        raise NotImplementedError

    def split_with_offsets(self, text: str) -> List[dict]:
        """Returns {'text': str, 'start': int, 'end': int}
        """
        raise NotImplementedError


def split_sentences(text: str) -> List[str]:  # L1, L2, L3
    raise NotImplementedError
