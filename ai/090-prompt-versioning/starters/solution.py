# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class PromptRegistry:
    def __init__(self, opts: dict = None):
        pass

    def register(self, name: str, template: str, note: str = None) -> dict:
        """Returns {'name': str, 'version': int, 'template': str, 'variables': List[str], 'createdAt': int, 'note': str}
        """
        raise NotImplementedError

    def get(self, name: str, ref: Any = None) -> dict:
        """Returns {'name': str, 'version': int, 'template': str, 'variables': List[str], 'createdAt': int, 'note': str}
        """
        raise NotImplementedError

    def list(self, name: str) -> List[dict]:
        """Returns {'name': str, 'version': int, 'template': str, 'variables': List[str], 'createdAt': int, 'note': str}
        """
        raise NotImplementedError

    def render(self, name: str, vars: Dict[str, Any], ref: Any = None) -> str:
        raise NotImplementedError

    def set_label(self, name: str, label: str, version: int) -> None:
        raise NotImplementedError

    def labels(self, name: str) -> Dict[str, int]:
        raise NotImplementedError

    def diff(self, name: str, from_: Any, to: Any) -> List[dict]:
        """Returns {'op': str, 'line': str}
        """
        raise NotImplementedError

    def rollback(self, name: str, label: str) -> dict:
        """Returns {'name': str, 'version': int, 'template': str, 'variables': List[str], 'createdAt': int, 'note': str}
        """
        raise NotImplementedError

    def record_usage(self, name: str, version: int, usage: dict) -> None:
        raise NotImplementedError

    def stats(self, name: str) -> List[dict]:
        """Returns {'version': int, 'calls': int, 'successRate': float, 'avgLatencyMs': int, 'avgTokens': int}
        """
        raise NotImplementedError
