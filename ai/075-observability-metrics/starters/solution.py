# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def percentile(values: List[int], p: int) -> int:  # L1
    raise NotImplementedError


class MetricsAggregator:  # L1, L2, L3
    def __init__(self):
        pass

    def record(self, e: dict) -> None:
        raise NotImplementedError

    def models(self) -> List[str]:
        raise NotImplementedError

    def latency_percentile(self, model: str, p: int) -> Optional[int]:
        raise NotImplementedError

    def summary(self, model: str) -> Optional[dict]:
        """Returns LatencySummary = {'count': int, 'p50': int, 'p95': int, 'p99': int}
        """
        raise NotImplementedError

    def ttft_percentile(self, model: str, p: int) -> Optional[int]:
        raise NotImplementedError

    def tokens_per_second(self, model: str) -> Optional[float]:
        raise NotImplementedError

    def error_rate(self, model: str, window_ms: int, now_ms: int) -> float:
        raise NotImplementedError

    def burn_rate(self, model: str, window_ms: int, now_ms: int, slo: float) -> float:
        raise NotImplementedError

    def check_alert(self, model: str, now_ms: int, cfg: dict) -> dict:
        """Returns AlertResult = {'firing': bool, 'longBurn': float, 'shortBurn': float}
        """
        raise NotImplementedError
