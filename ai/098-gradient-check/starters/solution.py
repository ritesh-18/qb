# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class Value:  # L1, L2, L3
    def __init__(self, data: float, prev: List['Value'] = None, op: str = ''):
        pass

    def add(self, other: Any) -> 'Value':
        raise NotImplementedError

    def mul(self, other: Any) -> 'Value':
        raise NotImplementedError

    def backward(self) -> None:
        raise NotImplementedError

    def neg(self) -> 'Value':
        raise NotImplementedError

    def sub(self, other: Any) -> 'Value':
        raise NotImplementedError

    def pow(self, n: int) -> 'Value':
        raise NotImplementedError

    def div(self, other: Any) -> 'Value':
        raise NotImplementedError

    def exp(self) -> 'Value':
        raise NotImplementedError

    def tanh(self) -> 'Value':
        raise NotImplementedError

    def relu(self) -> 'Value':
        raise NotImplementedError

    def topo(self) -> List['Value']:
        raise NotImplementedError

    def zero_grad(self) -> None:
        raise NotImplementedError

    # The tests read self.data (float).

    # The tests read self.grad (int).

    # The tests read self.op (str).

    # The tests read self.prev (List['Value']).


def numerical_gradient(f: Callable[[List[int]], int], xs: List[int], eps: int = 1e-5) -> List[float]:  # L3
    raise NotImplementedError


def relative_error(a: int, b: int) -> float:  # L3
    raise NotImplementedError


def grad_check(build: Callable[[List['Value']], 'Value'], xs: List[float], opts: dict = None) -> dict:  # L3
    """Returns GradCheckResult = {'ok': bool, 'maxRelError': float, 'analytic': List[float], 'numeric': List[float]}
    """
    raise NotImplementedError
