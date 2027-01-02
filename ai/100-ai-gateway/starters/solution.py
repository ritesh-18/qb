# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L2 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


def compose(middlewares: List[Callable[[dict, Callable[[], dict]], dict]], final: Callable[[dict], dict]) -> Callable[[dict], dict]:  # L2
    raise NotImplementedError


class Gateway:  # L3
    def __init__(self, opts: dict):
        pass

    def handle(self, req: dict) -> dict:
        """Returns {'text': str, 'provider': str, 'model': str, 'cached': bool, 'usage': dict}
        """
        raise NotImplementedError

    def usage(self, key_id: str) -> dict:
        """Returns Usage = {'requests': int, 'cacheHits': int, 'errors': int, 'inputTokens': int, 'outputTokens': int}
        """
        raise NotImplementedError
