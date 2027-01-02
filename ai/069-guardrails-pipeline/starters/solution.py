# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L3 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class GuardrailsPipeline:  # L1, L2, L3
    def __init__(self, checks: List[dict], opts: dict = None):
        pass

    def run_input(self, text: str) -> dict:
        """Returns {'stage': str, 'allowed': bool, 'blockedBy': Optional[str], 'warnings': List[str], 'results': List[dict], 'totalMs': int}
        """
        raise NotImplementedError

    def run_output(self, text: str) -> dict:
        """Returns {'stage': str, 'allowed': bool, 'blockedBy': Optional[str], 'warnings': List[str], 'results': List[dict], 'totalMs': int}
        """
        raise NotImplementedError

    def guard(self, input: str, llm: Callable[[str], str]) -> dict:
        """Returns {'status': str, 'output': Optional[str], 'inputReport': dict, 'outputReport': Optional[dict]}
        """
        raise NotImplementedError
