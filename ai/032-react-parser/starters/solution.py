# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: PARSE_ERROR_OBSERVATION (define them yourself if you need them).


def parse_re_act(text: str) -> Any:  # L1, L2
    raise NotImplementedError


def truncate_observation(obs: str, max: int) -> str:  # L3
    raise NotImplementedError


def render_scratchpad(steps: List[dict]) -> str:  # L3
    raise NotImplementedError


def run_re_act(opts: dict) -> dict:  # L3
    """Returns {'answer': str, 'steps': List[dict]}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError
