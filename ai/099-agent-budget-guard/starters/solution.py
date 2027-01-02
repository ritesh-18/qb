# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class KillSwitch:  # L3
    def __init__(self):
        pass

    def kill(self, reason: str = 'killed by operator') -> None:
        raise NotImplementedError

    @property
    def killed(self) -> bool:
        raise NotImplementedError

    @property
    def reason(self) -> Optional[str]:
        raise NotImplementedError


def run_agent(llm: Callable[[List[dict]], dict], tools: Dict[str, Callable[[Dict[str, Any]], str]], opts: dict) -> dict:  # L1, L2, L3
    """Returns RunResult = {'reason': str, 'output': str, 'steps': int, 'tokens': int, 'cost': float, 'trace': List[Any]}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def explain(result: dict) -> str:  # L3
    raise NotImplementedError
