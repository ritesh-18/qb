# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L1, L3 are TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class IngestionQueue:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def enqueue(self, doc: dict) -> str:
        raise NotImplementedError

    def drain(self) -> None:
        raise NotImplementedError

    def dead_letters(self) -> List[dict]:
        """Returns {'doc': dict, 'error': str, 'attempts': int}
        """
        raise NotImplementedError

    def retry_dead_letters(self) -> int:
        raise NotImplementedError

    def progress(self) -> dict:
        """Returns {'total': int, 'queued': int, 'inFlight': int, 'succeeded': int, 'failed': int, 'skipped': int}
        """
        raise NotImplementedError

    def on_progress(self, listener: Callable[[dict], None]) -> Callable[[], None]:
        raise NotImplementedError
