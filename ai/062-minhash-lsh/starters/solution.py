# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: EMPTY_SLOT (define them yourself if you need them).


def shingles(text: str, k: int = 3) -> Set[str]:  # L1, L2, L3
    raise NotImplementedError


def jaccard(a: Set[str], b: Set[str]) -> float:  # L1, L2
    raise NotImplementedError


class MinHasher:  # L2, L3
    def __init__(self, num_hashes: int, seed: int = 1):
        pass

    def signature(self, set: Set[str]) -> List[int]:
        raise NotImplementedError

    @staticmethod
    def estimate(a: List[int], b: List[int]) -> float:
        raise NotImplementedError

    # The tests read self.numHashes (int).

    # The tests read self.seed (int).


class LSHIndex:  # L3
    def __init__(self, opts: dict):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def add(self, id: str, signature: List[int]) -> None:
        raise NotImplementedError

    def candidates(self, signature: List[int], exclude_id: str = None) -> List[str]:
        raise NotImplementedError

    @staticmethod
    def threshold(bands: int, rows: int) -> float:
        raise NotImplementedError

    @staticmethod
    def probability(s: float, bands: int, rows: int) -> float:
        raise NotImplementedError

    @staticmethod
    def choose_bands_rows(num_hashes: int, target: float) -> dict:
        """Returns {'bands': int, 'rows': int}
        """
        raise NotImplementedError

    # The tests read self.bands (int).

    # The tests read self.rows (int).


def find_near_duplicates(docs: Dict[str, str], opts: dict) -> List[Tuple[str, str, float]]:  # L3
    raise NotImplementedError
