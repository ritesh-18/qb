# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def cosine(a: List[int], b: List[int]) -> int:  # L1
    raise NotImplementedError


def format_example(e: dict) -> str:  # L2
    raise NotImplementedError


class FewShotSelector:  # L1, L2, L3
    def __init__(self, examples: List[dict], embed: Callable[[str], List[int]]):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def select(self, query: str, k: int) -> List[dict]:
        """Returns {'id': str, 'input': str, 'output': str, 'label': str}
        """
        raise NotImplementedError

    def select_within_budget(self, query: str, opts: dict) -> List[dict]:
        """Returns {'id': str, 'input': str, 'output': str, 'label': str}
        """
        raise NotImplementedError

    def select_diverse(self, query: str, opts: dict) -> List[dict]:
        """Returns {'id': str, 'input': str, 'output': str, 'label': str}
        """
        raise NotImplementedError
