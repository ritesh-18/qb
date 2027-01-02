# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def build_judge_prompt(rubric: dict, c: dict) -> str:  # L1
    raise NotImplementedError


def parse_score(text: str, scale: dict) -> Optional[float]:  # L1
    raise NotImplementedError


def run_judge(llm: Callable[[str], str], rubric: dict, cases: List[dict], opts: dict = None) -> List[dict]:  # L1
    """Returns JudgeResult = {'id': str, 'score': Optional[int], 'raw': str, 'attempts': int, 'error': str}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def build_pairwise_prompt(input: str, first: str, second: str) -> str:  # L2
    raise NotImplementedError


def parse_verdict(text: str) -> Optional[str]:  # L2
    raise NotImplementedError


def compare_pair(llm: Callable[[str], str], c: dict) -> dict:  # L2
    """Returns PairResult = {'id': str, 'winner': Optional[str], 'consistent': bool, 'verdicts': List[Optional[str]]}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def summarize_pairs(results: List[dict]) -> dict:  # L2
    """Returns PairSummary = {'aWins': int, 'bWins': int, 'ties': int, 'inconsistent': int, 'invalid': int, 'winRateB': float}
    """
    raise NotImplementedError


def cohens_kappa(a: List[Any], b: List[Any]) -> float:  # L3
    raise NotImplementedError


def agreement(judge: List[Optional[Any]], human: List[Any]) -> dict:  # L3
    """Returns Agreement = {'n': int, 'skipped': int, 'accuracy': float, 'kappa': float}
    """
    raise NotImplementedError
