# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def fnv1a(s: str) -> int:  # L1, L3
    raise NotImplementedError


def normal_cdf(x: float) -> float:  # L3
    raise NotImplementedError


def two_proportion_ztest(c1: int, n1: int, c2: int, n2: int, alpha: float = 0.05) -> dict:  # L3
    """Returns Significance = {'z': float, 'pValue': float, 'significant': bool, 'lift': float}
    """
    raise NotImplementedError


class Experiment:  # L1, L2, L3
    def __init__(self, id: str, variants: List[dict]):
        pass

    def assign(self, user_id: str) -> str:
        raise NotImplementedError

    def record_exposure(self, user_id: str) -> str:
        raise NotImplementedError

    def record_outcome(self, user_id: str, success: bool) -> None:
        raise NotImplementedError

    def results(self) -> List[dict]:
        """Returns VariantResult = {'variant': str, 'exposures': int, 'conversions': int, 'rate': float}
        """
        raise NotImplementedError

    def analyze(self, control: str, alpha: int = 0.05) -> List[dict]:
        """Returns VariantComparison = {'variant': str}
        """
        raise NotImplementedError

    # The tests read self.id (str).
