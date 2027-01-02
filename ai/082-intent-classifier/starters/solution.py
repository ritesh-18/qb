# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: UNKNOWN (define them yourself if you need them).


def cosine(a: List[int], b: List[int]) -> float:  # L1, L2
    raise NotImplementedError


class IntentClassifier:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def add_example(self, intent: str, text: str) -> None:
        raise NotImplementedError

    def intents(self) -> List[str]:
        raise NotImplementedError

    def centroid(self, intent: str) -> Optional[List[float]]:
        raise NotImplementedError

    def classify(self, text: str) -> dict:
        """Returns {'intent': str, 'score': float}
        """
        raise NotImplementedError

    def scores(self, text: str) -> List[dict]:
        """Returns {'intent': str, 'score': float}
        """
        raise NotImplementedError

    def margin(self, text: str) -> float:
        raise NotImplementedError

    def pick_uncertain(self, texts: List[str], k: int) -> List[str]:
        raise NotImplementedError
