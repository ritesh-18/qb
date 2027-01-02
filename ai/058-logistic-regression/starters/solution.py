# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def sigmoid(x: int) -> float:  # L1
    raise NotImplementedError


def log_loss(y_true: List[int], probs: List[float]) -> float:  # L1
    raise NotImplementedError


class LogisticRegression:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def fit(self, x: List[List[int]], y: List[int]) -> 'LogisticRegression':
        return self

    def predict_proba(self, x: List[List[float]]) -> List[float]:
        raise NotImplementedError

    def predict(self, x: List[List[float]], threshold: float = 0.5) -> List[int]:
        """The threshold argument is L2.
        """
        raise NotImplementedError

    @property
    def weights(self) -> List[float]:
        raise NotImplementedError

    @property
    def bias(self) -> int:
        raise NotImplementedError

    @property
    def loss_history(self) -> List[float]:
        raise NotImplementedError


def binary_metrics(y_true: List[int], y_pred: List[int]) -> dict:  # L2
    """Returns BinaryMetrics = {'accuracy': float, 'precision': float, 'recall': float, 'f1': float}
    """
    raise NotImplementedError


class SoftmaxRegression:  # L3
    def __init__(self, opts: dict):
        pass

    def fit(self, x: List[List[float]], y: List[int], num_classes: int = None) -> 'SoftmaxRegression':
        return self

    def predict_proba(self, x: List[List[float]]) -> List[List[float]]:
        raise NotImplementedError

    def predict(self, x: List[List[float]]) -> List[int]:
        raise NotImplementedError

    @property
    def weights(self) -> List[List[float]]:
        """One weight row per class: weights[c][j].
        """
        raise NotImplementedError

    @property
    def biases(self) -> List[float]:
        raise NotImplementedError

    @property
    def loss_history(self) -> List[float]:
        raise NotImplementedError
