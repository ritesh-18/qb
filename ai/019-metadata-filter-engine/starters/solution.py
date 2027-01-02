# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def evaluate(filter: Any, meta: Dict[str, Any]) -> bool:  # L1
    raise NotImplementedError


def compile(filter: Any, schema: Dict[str, str] = None) -> Callable[[Dict[str, Any]], bool]:  # L2, L3
    raise NotImplementedError


def to_sql(filter: Any, schema: Dict[str, str], opts: dict = None) -> dict:  # L3
    """Returns {'sql': str, 'params': List[Any]}
    """
    raise NotImplementedError
