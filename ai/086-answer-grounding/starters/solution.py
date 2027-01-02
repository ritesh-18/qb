# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: STOPWORDS (define them yourself if you need them).


def split_sentences(text: str) -> List[str]:  # L1
    raise NotImplementedError


def content_words(text: str) -> List[str]:  # L1
    raise NotImplementedError


def sentence_support(sentence: str, sources: List[str]) -> float:  # L1
    raise NotImplementedError


def check_grounding(answer: str, sources: List[str], opts: dict = None) -> dict:  # L1, L2, L3
    """Returns {'sentences': List[dict], 'score': float, 'grounded': bool, 'unsupportedNumbers': List[str], 'unsupportedEntities': List[str]}
    """
    raise NotImplementedError


def extract_numbers(text: str) -> List[dict]:  # L2
    """Returns {'raw': str, 'value': float}
    """
    raise NotImplementedError


def extract_entities(text: str) -> List[str]:  # L3
    raise NotImplementedError
