# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def create_rng(seed: int) -> Callable[[], int]:  # L3
    """Seeded PRNG returning floats in [0, 1). (L3, but the MLP uses it from L2.)
    """
    raise NotImplementedError


class Perceptron:  # L1
    def __init__(self, inputs: int):
        pass

    @property
    def weights(self) -> List[int]:
        raise NotImplementedError

    @property
    def bias(self) -> int:
        raise NotImplementedError

    def predict(self, x: List[int]) -> str:
        raise NotImplementedError

    def train(self, x: List[List[int]], y: List[int], opts: dict = None) -> dict:
        """Returns {'converged': bool, 'epochs': int, 'errors': List[int]}
        """
        raise NotImplementedError


class MLP:  # L2, L3
    def __init__(self, opts: dict):
        pass

    def get_params(self) -> dict:
        """Returns MLPParams = {'W1': List[List[float]], 'b1': List[float], 'W2': List[float], 'b2': float}
        """
        raise NotImplementedError

    def set_params(self, p: dict) -> None:
        raise NotImplementedError

    def forward(self, x: List[float]) -> float:
        raise NotImplementedError

    def predict(self, x: List[int]) -> str:
        raise NotImplementedError

    def loss(self, x: List[List[float]], y: List[int]) -> float:
        raise NotImplementedError

    def gradients(self, x: List[List[int]], y: List[int]) -> dict:
        """Returns MLPParams = {'W1': List[List[float]], 'b1': List[float], 'W2': List[float], 'b2': float}
        """
        raise NotImplementedError

    def step(self, x: List[List[int]], y: List[int], lr: float) -> float:
        raise NotImplementedError

    def train(self, x: List[List[int]], y: List[int], opts: dict) -> List[float]:
        raise NotImplementedError

    # The tests read self.inputs (int).

    # The tests read self.hidden (int).
