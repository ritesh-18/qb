# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class MessageAggregator:  # L1
    def __init__(self, opts: dict = None):
        pass

    def push(self, chunk: dict) -> None:
        raise NotImplementedError

    @property
    def text(self) -> str:
        raise NotImplementedError

    def tool_calls(self) -> List[dict]:
        """Returns {'index': int, 'id': str, 'name': str, 'arguments': str}
        """
        raise NotImplementedError

    def parsed_tool_calls(self) -> List[dict]:
        """Returns {'id': str, 'name': str, 'args': Any}
        """
        raise NotImplementedError

    @property
    def finish_reason(self) -> Optional[str]:
        raise NotImplementedError

    def result(self) -> dict:
        """Returns {'role': str, 'content': str, 'toolCalls': List[Any], 'finishReason': str, 'complete': bool}
        """
        raise NotImplementedError
