# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class KnowledgeGraph:  # L1, L2, L3
    def __init__(self):
        pass

    def add(self, s: str, p: str, o: str) -> bool:
        raise NotImplementedError

    def has(self, s: str, p: str, o: str) -> bool:
        raise NotImplementedError

    def remove(self, s: str, p: str, o: str) -> bool:
        raise NotImplementedError

    @property
    def size(self) -> int:
        raise NotImplementedError

    def query(self, pattern: dict = None) -> List[dict]:
        """Returns Triple = {'s': str, 'p': str, 'o': str}
        """
        raise NotImplementedError

    def neighbors(self, entity: str) -> List[str]:
        raise NotImplementedError

    def two_hop(self, start: str, p1: str, p2: str) -> List[str]:
        raise NotImplementedError

    def find_paths(self, from_: str, to: str, max_hops: int = 2) -> List[List[dict]]:
        """Returns Triple = {'s': str, 'p': str, 'o': str}
        """
        raise NotImplementedError

    def resolve(self, name: str) -> str:
        raise NotImplementedError

    def add_alias(self, alias: str, canonical: str) -> None:
        raise NotImplementedError

    def merge(self, keep: str, drop: str) -> int:
        raise NotImplementedError

    def aliases_of(self, entity: str) -> List[str]:
        raise NotImplementedError
