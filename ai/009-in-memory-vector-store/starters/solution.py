# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def matches_filter(metadata: Dict[str, Any], filter: Dict[str, Any]) -> bool:  # L2
    raise NotImplementedError


class VectorStore:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def add(self, r: dict) -> None:
        raise NotImplementedError

    def count(self, namespace: str = 'default') -> int:
        raise NotImplementedError

    def search(self, vector: List[float], k: int, opts: dict = None) -> List[dict]:
        """Returns {'id': str, 'score': float, 'metadata': Dict[str, Any]}
        """
        raise NotImplementedError

    def get(self, id: str, namespace: str = 'default') -> Optional[dict]:
        """Returns {'id': str, 'vector': List[float], 'metadata': Dict[str, Any], 'namespace': str}
        """
        raise NotImplementedError

    def upsert(self, r: dict) -> None:
        raise NotImplementedError

    def delete(self, id: str, namespace: str = 'default') -> bool:
        raise NotImplementedError

    def namespaces(self) -> List[str]:
        raise NotImplementedError

    def to_json(self) -> str:
        raise NotImplementedError

    @staticmethod
    def from_json(json: str) -> 'VectorStore':
        raise NotImplementedError

    # The tests read self.dim (int).
