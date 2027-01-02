# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def assert_select_only(sql: str) -> None:  # L1
    raise NotImplementedError


def enforce_policy(sql: str, policy: dict) -> str:  # L2
    raise NotImplementedError


def inject_tenant_filter(sql: str, policy: dict, scope: dict) -> dict:  # L3
    """Returns {'sql': str, 'params': List[str]}
    """
    raise NotImplementedError
