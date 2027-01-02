# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Note: L1, L2 are TypeScript/JavaScript-only in Python for now: its tests tell null and undefined apart, and Python has only None.


class Tracer:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def start_span(self, name: str, parent: 'Span' = None) -> 'Span':
        raise NotImplementedError

    def run(self, name: str, fn: Callable[['Span'], Any], parent: 'Span' = None) -> Any:
        raise NotImplementedError

    def spans(self) -> List['Span']:
        raise NotImplementedError

    def get_span(self, id: str) -> Optional['Span']:
        raise NotImplementedError

    def export_tree(self) -> List[dict]:
        """Returns SpanNode = {'id': str, 'name': str, 'duration': Optional[int], 'status': str, 'attributes': Dict[str, Any], 'children': List[dict]}
        """
        raise NotImplementedError

    def slowest_path(self, root_id: str) -> List[str]:
        raise NotImplementedError

    def self_time(self, id: str) -> int:
        raise NotImplementedError

    def totals(self, root_id: str) -> dict:
        """Returns Totals = {'inputTokens': int, 'outputTokens': int, 'costUsd': float}
        """
        raise NotImplementedError
