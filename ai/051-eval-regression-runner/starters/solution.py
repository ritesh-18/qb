# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def run_check(check: Any, output: str) -> Optional[str]:  # L1
    raise NotImplementedError


def run_suite(system: Callable[[str], str], cases: List[dict]) -> dict:  # L1, L2, L3
    """Returns SuiteResult = {'results': List[dict], 'passed': int, 'failed': int, 'passRate': float}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def to_baseline(result: dict) -> Dict[str, bool]:  # L2
    raise NotImplementedError


def compare_to_baseline(baseline: Dict[str, bool], current: dict, opts: dict = None) -> dict:  # L2, L3
    """Returns Comparison = {'regressions': List[str], 'flakyRegressions': List[str], 'fixes': List[str], 'newCases': List[str], 'removedCases': List[str], 'baselinePassRate': float, 'currentPassRate': float, 'passRateDelta': float, 'ok': bool}
    """
    raise NotImplementedError


def run_repeated(system: Callable[[str], str], cases: List[dict], runs: int) -> dict:  # L3
    """Returns RepeatedResult = {'runs': int, 'cases': List[dict], 'flaky': List[str]}
    """
    # This is async in the tests; a plain function or an async def both work.
    raise NotImplementedError


def render_markdown_report(input: dict) -> str:  # L3
    raise NotImplementedError
