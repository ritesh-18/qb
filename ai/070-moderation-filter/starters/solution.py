# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class ModerationFilter:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def check(self, text: str) -> dict:
        """Returns {'flagged': bool, 'action': str, 'maxSeverity': Optional[str], 'categories': List[str], 'matches': List[dict]}
        """
        raise NotImplementedError

    def mask(self, text: str) -> str:
        raise NotImplementedError
