# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: STOPWORDS (define them yourself if you need them).


def split_sentences(text: str) -> List[str]:  # L1
    raise NotImplementedError


def parse_citations(answer: str) -> List[dict]:  # L1
    """Returns {'index': int, 'text': str, 'citations': List[int]}
    """
    raise NotImplementedError


def content_words(text: str) -> List[str]:  # L2
    raise NotImplementedError


def overlap_score(sentence: str, source: str) -> float:  # L2
    raise NotImplementedError


def verify_citations(answer: str, sources: List[dict], opts: dict = None) -> List[Any]:  # L2
    raise NotImplementedError


def report(answer: str, sources: List[dict], opts: Any = None) -> dict:  # L3
    """Returns {'sentences': List[Any], 'unsupported': List[dict], 'supportRate': float}
    """
    raise NotImplementedError
