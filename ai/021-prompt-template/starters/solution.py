# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def render(template: str, vars: Dict[str, Any], opts: dict = None) -> str:  # L1, L2, L3
    raise NotImplementedError


def build_prompt(sections: List[dict], budget: int, count_tokens: Callable[[str], int], separator: str = None) -> dict:  # L3
    """Returns {'text': str, 'included': List[str], 'dropped': List[str], 'tokens': int}
    """
    raise NotImplementedError
