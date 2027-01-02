# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L2 is TypeScript/JavaScript-only in Python for now: its tests tell null and undefined apart, and Python has only None.


class JsonStreamSplitter:  # L1
    def __init__(self):
        pass

    def push(self, chunk: str) -> List[Any]:
        raise NotImplementedError

    @property
    def pending(self) -> bool:
        raise NotImplementedError

    def end(self) -> None:
        raise NotImplementedError


def parse_partial_json(text: str) -> Any:  # L2
    raise NotImplementedError


class PartialJsonStream:  # L3
    def __init__(self, on_update: Callable[[dict], None]):
        pass

    def push(self, chunk: str) -> None:
        raise NotImplementedError

    def snapshot(self) -> Any:
        raise NotImplementedError
