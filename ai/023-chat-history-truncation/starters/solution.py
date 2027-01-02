# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: MESSAGE_OVERHEAD, SUMMARY_PREFIX (define them yourself if you need them).
#
# Note: L3 is TypeScript/JavaScript-only in Python for now: its tests depend on JavaScript timers, promise timing, cancellation or concurrent calls, which don't cross the language bridge yet.


class BufferMemory:  # L1
    def __init__(self, max_messages: int):
        pass

    def add(self, message: dict) -> None:
        raise NotImplementedError

    def get_messages(self) -> List[dict]:
        """Returns {'role': str, 'content': str}
        """
        raise NotImplementedError

    def clear(self) -> None:
        raise NotImplementedError


class TokenWindowMemory:  # L2
    def __init__(self, opts: dict):
        pass

    def cost(self, m: dict) -> int:
        raise NotImplementedError

    def add(self, message: dict) -> None:
        raise NotImplementedError

    def get_messages(self) -> List[dict]:
        """Returns {'role': str, 'content': str}
        """
        raise NotImplementedError

    def total_tokens(self) -> int:
        raise NotImplementedError


class SummaryMemory:  # L3
    def __init__(self, opts: Any):
        pass

    def add(self, message: dict) -> None:
        raise NotImplementedError

    @property
    def summary_calls(self) -> int:
        raise NotImplementedError

    @property
    def current_summary(self) -> Optional[str]:
        raise NotImplementedError

    def get_messages(self) -> List[dict]:
        """Returns {'role': str, 'content': str}
        """
        raise NotImplementedError
