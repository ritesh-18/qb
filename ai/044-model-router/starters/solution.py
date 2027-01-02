# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: TIERS (define them yourself if you need them).


class ModelRouter:  # L1, L2, L3
    def __init__(self, rules: List[dict], default_tier: str, opts: dict = None):
        pass

    def route(self, prompt: str) -> dict:
        """Returns RouteDecision = {'tier': str, 'rule': Optional[str]}
        """
        raise NotImplementedError

    def complete(self, prompt: str, models: Dict[str, Callable[[str], dict]]) -> dict:
        """Returns CompletionResult = {'text': str, 'tier': str, 'confidence': float, 'attempts': List[str], 'cost': float, 'budgetLimited': bool}
        """
        raise NotImplementedError

    def spent_today(self) -> float:
        raise NotImplementedError
