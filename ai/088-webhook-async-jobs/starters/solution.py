# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L3 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


def sign(secret: str, timestamp: int, body: str) -> str:  # L2
    raise NotImplementedError


def verify_signature(secret: str, body: str, headers: Dict[str, str], now: int, tolerance_ms: int = None) -> bool:  # L2
    raise NotImplementedError


class JobApi:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def submit(self, input: str, opts: dict = None) -> str:
        raise NotImplementedError

    def get(self, id: str) -> Optional[dict]:
        """Returns {'id': str, 'status': str, 'result': str, 'error': str, 'createdAt': int, 'finishedAt': int}
        """
        raise NotImplementedError

    def wait(self, id: str) -> dict:
        """Returns {'id': str, 'status': str, 'result': str, 'error': str, 'createdAt': int, 'finishedAt': int}
        """
        raise NotImplementedError

    def deliveries(self, id: str) -> List[dict]:
        """Returns {'attempt': int, 'status': int, 'error': str}
        """
        raise NotImplementedError

    def cancel(self, id: str) -> bool:
        raise NotImplementedError

    def sweep(self) -> int:
        raise NotImplementedError
