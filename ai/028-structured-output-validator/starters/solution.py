# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: FEEDBACK_HEADER, FEEDBACK_FOOTER (define them yourself if you need them).


def format_path(path: List[Any]) -> str:  # L1
    raise NotImplementedError


def validate(value: Any, schema: Any) -> List[dict]:  # L1
    """Returns {'path': List[Any], 'code': str, 'message': str}
    """
    raise NotImplementedError


def parse(value: Any, schema: Any, options: dict = None) -> Any:  # L2
    raise NotImplementedError


def format_errors(errors: List[dict]) -> str:  # L3
    raise NotImplementedError


def generate_structured(opts: dict) -> dict:  # L3
    """Returns {'data': Any, 'attempts': int}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError
