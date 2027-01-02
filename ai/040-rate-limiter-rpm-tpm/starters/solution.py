# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L3 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class RpmTpmLimiter:  # L1, L2
    def __init__(self, opts: dict):
        pass

    def try_acquire(self, estimated_tokens: int = 0) -> Optional[dict]:
        """Returns Lease = {'id': int, 'at': int, 'estimatedTokens': int}
        """
        raise NotImplementedError

    def usage(self) -> dict:
        """Returns {'requests': int, 'tokens': int}
        """
        raise NotImplementedError

    def reconcile(self, lease: dict, actual_tokens: int) -> None:
        raise NotImplementedError

    def wait_time_ms(self, estimated_tokens: int = 0) -> int:
        raise NotImplementedError


class FairScheduler:  # L3
    def __init__(self, opts: dict):
        pass

    def submit(self, tenant: str, model: str, estimated_tokens: int) -> dict:
        """Returns Lease = {'id': int, 'at': int, 'estimatedTokens': int}
        """
        raise NotImplementedError

    def pump(self) -> List[dict]:
        """Returns Grant = {'tenant': str, 'model': str, 'lease': dict}
        """
        raise NotImplementedError

    def reconcile(self, model: str, lease: dict, actual_tokens: int) -> None:
        raise NotImplementedError

    def queue_length(self, tenant: str = None) -> int:
        raise NotImplementedError
