# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L2, L3 are TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


def canonical_json(value: Any) -> str:  # L3
    raise NotImplementedError


def run_agent(opts: dict) -> dict:  # L1, L2, L3
    """Returns {'output': Optional[str], 'messages': List[Any], 'steps': int, 'stopReason': str, 'usage': dict}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError
