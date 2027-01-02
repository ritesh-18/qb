# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class ApprovalWorkflow:  # L1, L2
    def __init__(self, opts: dict):
        pass

    def start(self, thread_id: str, input: Any) -> Any:
        raise NotImplementedError

    def resume(self, thread_id: str, decision: Any) -> Any:
        raise NotImplementedError

    def get_pending(self, thread_id: str) -> Optional[dict]:
        """Returns {'node': str, 'state': Any, 'since': int}
        """
        raise NotImplementedError

    def expire_stale(self) -> List[str]:
        raise NotImplementedError

    def audit(self, thread_id: str) -> List[dict]:
        """Returns {'at': int, 'threadId': str, 'node': str, 'action': str, 'actor': str, 'reason': str, 'patch': Any}
        """
        raise NotImplementedError
