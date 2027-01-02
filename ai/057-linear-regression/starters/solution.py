# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def fit_simple(xs: List[int], ys: List[int]) -> dict:  # L1
    """Returns SimpleFit = {'slope': float, 'intercept': int}
    """
    raise NotImplementedError


def mse(y_true: List[int], y_pred: List[float]) -> float:  # L1, L3
    raise NotImplementedError


def r2_score(y_true: List[int], y_pred: List[int]) -> int:  # L1
    raise NotImplementedError


class LinearRegression:  # L2, L3
    def __init__(self, opts: dict):
        pass

    def fit(self, x: List[List[int]], y: List[int], validation: dict = None) -> 'LinearRegression':
        """validation is L3 (early stopping).
        """
        return self

    def predict(self, x: List[List[int]]) -> List[float]:
        raise NotImplementedError

    @property
    def weights(self) -> List[float]:
        """Weights in the ORIGINAL feature scale.
        """
        raise NotImplementedError

    @property
    def bias(self) -> float:
        raise NotImplementedError

    @property
    def loss_history(self) -> List[float]:
        raise NotImplementedError

    @property
    def val_loss_history(self) -> List[float]:
        raise NotImplementedError

    @property
    def best_epoch(self) -> int:
        raise NotImplementedError

    @property
    def epochs_run(self) -> int:
        raise NotImplementedError
