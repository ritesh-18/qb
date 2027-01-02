# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: DEFAULT_SEPARATORS (define them yourself if you need them).


def split_recursive(text: str, max_size: int, separators: List[str] = None) -> List[str]:  # L1
    raise NotImplementedError


def merge_splits(splits: List[str], separator: str, chunk_size: int, chunk_overlap: int) -> List[str]:  # L2
    raise NotImplementedError


class RecursiveSplitter:  # L2
    def __init__(self, opts: dict):
        pass

    def split_text(self, text: str) -> List[str]:
        raise NotImplementedError

    # The tests read self.chunkSize (int).

    # The tests read self.chunkOverlap (int).

    # The tests read self.separators (List[str]).


def segment_blocks(text: str) -> List[dict]:  # L3
    """Returns {'kind': str, 'text': str}
    """
    raise NotImplementedError


def split_document(text: str, opts: Any) -> List[dict]:  # L3
    """Returns {'text': str, 'metadata': Any}
    """
    raise NotImplementedError
