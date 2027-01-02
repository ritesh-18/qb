# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class TimeMap:  # L1, L2, L3
    def __init__(self):
        pass

    def set(self, key: str, value: str, timestamp: int) -> None:
        """L1. L3: timestamps may arrive out of order; the same key and timestamp overwrites.
        """
        raise NotImplementedError

    def get(self, key: str, timestamp: int) -> str:
        """L1 (L2: O(log n)). Value with the largest timestamp <= t, or ''.
        """
        raise NotImplementedError

    def history(self, key: str, from_: int, to: int) -> List[dict]:
        """L3. Versions with from <= timestamp <= to, ascending. RangeError if from > to.
        
        Returns Version = {'timestamp': int, 'value': str}
        """
        raise NotImplementedError
