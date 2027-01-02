# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def count_words(text: str) -> int:  # L1
    raise NotImplementedError


def estimate_tokens(text: str, method: str = 'max') -> int:  # L1, L2
    raise NotImplementedError


class TokenBudget:  # L2, L3
    def __init__(self, models: Dict[str, dict], opts: dict = None):
        pass

    def prompt_tokens(self, prompt: str) -> int:
        raise NotImplementedError

    def check(self, model: str, prompt: str, max_output_tokens: int) -> dict:
        """Returns {'fits': bool, 'reason': str, 'promptTokens': int, 'outputTokens': int, 'total': int, 'remaining': int}
        """
        raise NotImplementedError

    def max_prompt_tokens(self, model: str, max_output_tokens: int) -> int:
        raise NotImplementedError

    def cost(self, model: str, usage: dict) -> dict:
        """Returns {'input': float, 'cachedInput': float, 'output': float, 'total': float}
        """
        raise NotImplementedError

    def worst_case_cost(self, model: str, prompt: str, max_output_tokens: int) -> float:
        raise NotImplementedError

    def cheapest_fitting(self, prompt: str, max_output_tokens: int) -> Optional[str]:
        raise NotImplementedError
