# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def build_rewrite_prompt(history: List[dict], question: str, max_history: int = 6) -> str:  # L1
    raise NotImplementedError


def build_expand_prompt(question: str, n: int) -> str:  # L2
    raise NotImplementedError


def parse_query_list(text: str) -> List[str]:  # L2
    raise NotImplementedError


def build_hyde_prompt(question: str) -> str:  # L3
    raise NotImplementedError


class QueryRewriter:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def rewrite(self, history: List[dict], question: str) -> str:
        raise NotImplementedError

    def expand(self, question: str, n: int) -> List[str]:
        raise NotImplementedError

    def multi_search(self, question: str, n: int, k: int) -> List[dict]:
        """Returns {'id': str, 'score': float}
        """
        raise NotImplementedError

    def hyde_search(self, question: str, k: int) -> dict:
        """Returns {'results': List[dict], 'usedHypothetical': bool}
        """
        raise NotImplementedError
