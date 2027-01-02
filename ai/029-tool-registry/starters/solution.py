# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L3 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


def validate_args(args: Any, schema: dict) -> List[str]:  # L2
    raise NotImplementedError


class ToolRegistry:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    def register(self, def_: dict) -> None:
        raise NotImplementedError

    def unregister(self, name: str) -> bool:
        raise NotImplementedError

    def has(self, name: str) -> bool:
        raise NotImplementedError

    def list(self) -> List[dict]:
        """Returns {'name': str, 'description': str, 'parameters': dict}
        """
        raise NotImplementedError

    def call(self, name: str, args: Any, ctx: dict = None) -> Any:
        raise NotImplementedError

    def audit_log(self) -> List[dict]:
        """Returns {'tool': str, 'caller': str, 'ok': bool, 'error': str, 'startedAt': int, 'durationMs': int}
        """
        raise NotImplementedError
