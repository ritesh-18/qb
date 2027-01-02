# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def normalize_input(s: str) -> str:  # L3
    raise NotImplementedError


class FeedbackStore:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def register_response(self, r: dict) -> None:
        raise NotImplementedError

    def record(self, f: dict) -> None:
        raise NotImplementedError

    def counts(self, response_id: str) -> dict:
        """Returns {'up': int, 'down': int}
        """
        raise NotImplementedError

    def by_prompt_version(self, opts: dict = None) -> List[dict]:
        """Returns VersionStats = {'promptVersion': str, 'responses': int, 'up': int, 'down': int, 'approvalRate': Optional[float]}
        """
        raise NotImplementedError

    def eval_cases(self) -> List[dict]:
        """Returns EvalCase = {'id': str, 'input': str, 'badOutputs': List[str], 'comments': List[str], 'promptVersions': List[str], 'responseIds': List[str], 'downvotes': int}
        """
        raise NotImplementedError

    def create_eval_cases(self) -> List[dict]:
        """Returns EvalCase = {'id': str, 'input': str, 'badOutputs': List[str], 'comments': List[str], 'promptVersions': List[str], 'responseIds': List[str], 'downvotes': int}
        """
        raise NotImplementedError
