# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: REFUSAL (define them yourself if you need them).


def build_prompt(question: str, chunks: List[dict]) -> str:  # L1
    raise NotImplementedError


def parse_citations(answer: str, chunks: List[dict]) -> dict:  # L2
    """Returns {'citations': List[dict], 'invalidCitations': List[int]}
    """
    raise NotImplementedError


class RagPipeline:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def answer(self, question: str) -> dict:
        """Returns {'answer': str, 'chunks': List[dict], 'citations': List[dict], 'invalidCitations': List[int], 'grounded': bool, 'refused': bool}
        """
        raise NotImplementedError

    def answer_json(self, question: str) -> str:
        raise NotImplementedError
