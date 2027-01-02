# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class EmbeddingCache:  # L1, L2, L3
    def __init__(self, capacity: int, model: str = 'default'):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def has(self, text: str) -> bool:
        raise NotImplementedError

    def get(self, text: str) -> Optional[List[int]]:
        raise NotImplementedError

    def set(self, text: str, vector: List[int]) -> None:
        raise NotImplementedError

    @staticmethod
    def key_for(text: str, model: str) -> str:
        raise NotImplementedError

    @property
    def model(self) -> str:
        raise NotImplementedError

    def use_model(self, model: str) -> None:
        raise NotImplementedError

    def purge_other_models(self) -> int:
        raise NotImplementedError

    def get_many(self, texts: List[str]) -> dict:
        """Returns BatchGetResult = {'found': Dict[str, List[int]], 'missing': List[str]}
        """
        raise NotImplementedError

    def embed_many(self, texts: List[str], embed: Callable[[List[str]], List[List[int]]]) -> List[List[int]]:
        raise NotImplementedError

    def to_json(self) -> dict:
        """Returns SerializedCache = {'version': str, 'model': str, 'entries': List[dict]}
        """
        raise NotImplementedError

    @staticmethod
    def from_json(data: dict, capacity: int) -> 'EmbeddingCache':
        raise NotImplementedError
