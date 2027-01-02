# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class MarkovChain:  # L1, L2, L3
    def __init__(self, order: int = 1):
        pass

    def train(self, text: str) -> None:
        raise NotImplementedError

    def transitions(self, state: List[str]) -> Dict[str, int]:
        raise NotImplementedError

    @property
    def start_states(self) -> List[List[str]]:
        raise NotImplementedError

    def generate(self, opts: dict) -> dict:
        """Returns {'text': str, 'words': List[str], 'stoppedBy': str}
        """
        raise NotImplementedError

    # The tests read self.order (int).
