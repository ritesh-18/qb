# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class Matrix:  # L1
    def __init__(self, rows: int, cols: int, data: List[int] = None):
        pass

    @staticmethod
    def from(arr: List[List[int]]) -> 'Matrix':
        raise NotImplementedError

    @staticmethod
    def zeros(rows: int, cols: int) -> 'Matrix':
        raise NotImplementedError

    @property
    def shape(self) -> List[int]:
        raise NotImplementedError

    def get(self, i: int, j: int) -> int:
        raise NotImplementedError

    def set(self, i: int, j: int, v: int) -> None:
        raise NotImplementedError

    def to_array(self) -> List[List[float]]:
        raise NotImplementedError

    def matmul(self, other: 'Matrix') -> 'Matrix':
        raise NotImplementedError

    def transpose(self) -> 'Matrix':
        raise NotImplementedError

    def add(self, other: Any) -> 'Matrix':
        raise NotImplementedError

    def sub(self, other: Any) -> 'Matrix':
        raise NotImplementedError

    def mul(self, other: Any) -> 'Matrix':
        raise NotImplementedError

    def div(self, other: Any) -> 'Matrix':
        raise NotImplementedError

    def map(self, fn: Callable[[int], int]) -> 'Matrix':
        raise NotImplementedError

    def sum(self) -> int:
        raise NotImplementedError

    def sum(self, axis: str) -> 'Matrix':
        raise NotImplementedError

    def sum(self, axis: str = None) -> Any:
        raise NotImplementedError

    def mean(self) -> int:
        raise NotImplementedError

    def mean(self, axis: str) -> 'Matrix':
        raise NotImplementedError

    def mean(self, axis: str = None) -> Any:
        raise NotImplementedError

    # The tests read self.rows (int).

    # The tests read self.cols (int).

    # The tests read self.data ('Float64Array').


def erf(x: float) -> float:  # L3
    raise NotImplementedError


def gelu(x: 'Matrix', approximate: str = 'none') -> 'Matrix':  # L3
    raise NotImplementedError


def layer_norm(x: 'Matrix', gamma: List[int], beta: List[float], eps: int = 1e-5) -> 'Matrix':  # L3
    raise NotImplementedError
