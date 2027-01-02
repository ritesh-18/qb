# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def tokenize(text: str) -> List[str]:  # L1
    raise NotImplementedError


class NaiveBayes:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    def fit(self, docs: List[str], labels: List[str]) -> 'NaiveBayes':
        return self

    @property
    def classes(self) -> List[str]:
        raise NotImplementedError

    @property
    def vocabulary_size(self) -> int:
        raise NotImplementedError

    def prior(self, cls: str) -> float:
        raise NotImplementedError

    def word_prob(self, word: str, cls: str) -> float:
        raise NotImplementedError

    def predict(self, text: str) -> str:
        raise NotImplementedError

    def predict_log_proba(self, text: str) -> Dict[str, float]:
        raise NotImplementedError

    def predict_proba(self, text: str) -> Dict[str, float]:
        raise NotImplementedError

    def top_features(self, cls: str, k: int) -> List[dict]:
        """Returns Feature = {'word': str, 'score': float}
        """
        raise NotImplementedError

    def explain(self, text: str, k: int = 5) -> dict:
        """Returns Explanation = {'predicted': str, 'runnerUp': str, 'contributions': List[dict]}
        """
        raise NotImplementedError
