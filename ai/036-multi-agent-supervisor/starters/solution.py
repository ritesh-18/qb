# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: FINISH (define them yourself if you need them).


class Supervisor:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def run(self, task: str) -> dict:
        """Returns {'state': dict, 'trace': List[str], 'handoffs': int}
        """
        raise NotImplementedError

    def fan_out(self, task: str, worker_names: List[str], opts: dict = None) -> dict:
        """Returns {'content': str, 'data': Dict[str, Any], 'conflicts': List[dict], 'errors': List[dict]}
        """
        raise NotImplementedError
