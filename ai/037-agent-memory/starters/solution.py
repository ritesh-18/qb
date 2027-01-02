# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def cosine(a: List[int], b: List[int]) -> int:  # L1
    raise NotImplementedError


def redact_pii(text: str) -> str:  # L3
    raise NotImplementedError


class AgentMemory:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def remember(self, text: str, opts: dict = None) -> dict:
        """Returns {'id': str, 'merged': bool}
        """
        raise NotImplementedError

    def recall(self, query: str, k: int) -> List[dict]:
        """Returns RecallResult = {'id': str, 'text': str, 'score': float}
        """
        raise NotImplementedError

    def get(self, id: str) -> Optional[dict]:
        """Returns Fact = {'id': str, 'text': str, 'createdAt': int, 'updatedAt': int, 'expiresAt': int}
        """
        raise NotImplementedError

    def size(self) -> int:
        raise NotImplementedError

    def forget(self, id: str) -> bool:
        raise NotImplementedError

    def sweep(self) -> int:
        raise NotImplementedError
