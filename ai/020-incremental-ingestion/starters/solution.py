# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def sha256(text: str) -> str:  # L1
    raise NotImplementedError


def chunk_text(text: str, size: int) -> List[str]:  # L1
    raise NotImplementedError


class Ingestor:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    @property
    def active_model(self) -> str:
        raise NotImplementedError

    def diff(self, docs: List[dict]) -> dict:
        """Returns {'added': List[str], 'changed': List[str], 'deleted': List[str], 'unchanged': List[str]}
        """
        raise NotImplementedError

    def chunks(self) -> List[dict]:
        """Returns {'id': str, 'docId': str, 'text': str, 'hash': str, 'vector': List[int], 'model': str}
        """
        raise NotImplementedError

    def sync(self, docs: List[dict]) -> Any:
        raise NotImplementedError

    def start_migration(self, embedder: dict) -> None:
        raise NotImplementedError

    def migration_status(self) -> Optional[dict]:
        """Returns {'from': str, 'to': str, 'migrated': int, 'total': int}
        """
        raise NotImplementedError

    def migrate_step(self, max_chunks: int) -> dict:
        """Returns {'migrated': int, 'remaining': int}
        """
        raise NotImplementedError

    def cutover(self) -> None:
        raise NotImplementedError
