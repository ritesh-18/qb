# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def tokenize(text: str) -> List[str]:  # L1
    raise NotImplementedError


def term_frequencies(text: str) -> Dict[str, int]:  # L1
    raise NotImplementedError


class TfidfVectorizer:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    def fit(self, docs: List[str]) -> 'TfidfVectorizer':
        return self

    @property
    def vocabulary(self) -> List[str]:
        raise NotImplementedError

    def index_of(self, term: str) -> int:
        raise NotImplementedError

    def transform_counts(self, doc: str) -> dict:
        """Returns SparseVector = {'indices': List[int], 'values': List[float]}
        """
        raise NotImplementedError

    def idf(self, term: str) -> float:
        raise NotImplementedError

    def transform(self, doc: str) -> dict:
        """Returns SparseVector = {'indices': List[int], 'values': List[float]}
        """
        raise NotImplementedError

    def fit_transform(self, docs: List[str]) -> List[dict]:
        """Returns SparseVector = {'indices': List[int], 'values': List[float]}
        """
        raise NotImplementedError


def cosine_similarity(a: dict, b: dict) -> float:  # L2
    raise NotImplementedError
