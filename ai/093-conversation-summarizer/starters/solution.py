# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L2 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class RollingMemory:  # L1, L2
    def __init__(self, opts: dict):
        pass

    def add(self, turn: dict) -> None:
        raise NotImplementedError

    def context(self) -> dict:
        """Returns ContextView = {'pinned': List[str], 'summaries': List[dict], 'recent': List[dict]}
        """
        raise NotImplementedError

    def tokens(self) -> int:
        raise NotImplementedError

    def pin(self, fact: str) -> None:
        raise NotImplementedError

    def unpin(self, fact: str) -> bool:
        raise NotImplementedError
