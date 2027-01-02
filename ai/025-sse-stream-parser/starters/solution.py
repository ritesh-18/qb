# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class SSEParser:
    def __init__(self, on_event: Callable[[dict], None], opts: dict = None):
        pass

    @property
    def last_event_id(self) -> Optional[str]:
        raise NotImplementedError

    @property
    def retry(self) -> Optional[int]:
        raise NotImplementedError

    @property
    def done(self) -> bool:
        raise NotImplementedError

    def push(self, chunk: Any) -> None:
        raise NotImplementedError

    def end(self) -> None:
        raise NotImplementedError

    def reset_connection(self) -> None:
        raise NotImplementedError


class SSEClient:  # L3
    def __init__(self, opts: dict):
        pass

    def run(self) -> dict:
        """Returns {'events': int, 'reconnects': int}
        """
        raise NotImplementedError
