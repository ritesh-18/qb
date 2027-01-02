# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def confusion_matrix(y_true: List[Any], y_pred: List[Any], labels: List[Any] = None) -> dict:  # L1
    """Returns ConfusionMatrix = {'labels': List[Any], 'matrix': List[List[int]]}
    """
    raise NotImplementedError


def accuracy(y_true: List[Any], y_pred: List[Any]) -> float:  # L1, L2
    raise NotImplementedError


def classification_report(y_true: List[Any], y_pred: List[Any], labels: List[Any] = None) -> dict:  # L2
    """Returns ClassificationReport = {'perClass': List[dict], 'macro': dict, 'micro': dict, 'weighted': dict, 'accuracy': float}
    """
    raise NotImplementedError


def threshold_sweep(y_true: List[int], scores: List[float], thresholds: List[float]) -> List[dict]:  # L3
    """Returns SweepRow = {'threshold': float, 'tp': int, 'fp': int, 'tn': int, 'fn': int, 'precision': float, 'recall': float, 'fpr': float}
    """
    raise NotImplementedError


def roc_curve(y_true: List[int], scores: List[float]) -> dict:  # L3
    """Returns RocCurve = {'thresholds': List[float], 'fpr': List[float], 'tpr': List[float]}
    """
    raise NotImplementedError


def roc_auc(y_true: List[int], scores: List[float]) -> float:  # L3
    raise NotImplementedError
