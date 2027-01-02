# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def compute_cost(usage: dict, pricing: Dict[str, dict]) -> float:  # L1
    raise NotImplementedError


class CostTracker:  # L2, L3
    def __init__(self, pricing: Dict[str, dict]):
        pass

    def record(self, event: dict) -> float:
        raise NotImplementedError

    def total(self) -> int:
        raise NotImplementedError

    def by_tenant(self) -> Dict[str, int]:
        raise NotImplementedError

    def by_feature(self, tenant: str = None) -> Dict[str, int]:
        raise NotImplementedError

    def report(self) -> List[dict]:
        """Returns ReportRow = {'tenant': str, 'feature': str, 'calls': int, 'inputTokens': int, 'outputTokens': int, 'cost': int}
        """
        raise NotImplementedError

    def set_budget(self, tenant: str, limit: int, thresholds: List[float] = None) -> None:
        raise NotImplementedError

    def on_alert(self, listener: Callable[[dict], None]) -> None:
        raise NotImplementedError

    def remaining(self, tenant: str) -> float:
        raise NotImplementedError

    def guard(self, tenant: str, estimated_cost: int = 0) -> None:
        raise NotImplementedError

    def reset_period(self) -> None:
        raise NotImplementedError
