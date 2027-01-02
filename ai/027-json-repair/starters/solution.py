# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: REPAIR_INSTRUCTION (define them yourself if you need them).


def extract_json(text: str) -> Optional[str]:  # L1
    raise NotImplementedError


def parse_llm_json(text: str) -> Any:  # L1
    raise NotImplementedError


def repair_json(text: str) -> str:  # L2
    raise NotImplementedError


def parse_lenient(text: str) -> Any:  # L2
    raise NotImplementedError


def validate(value: Any, schema: Any, path: str = '$') -> List[dict]:  # L3
    """Returns {'path': str, 'message': str}
    """
    raise NotImplementedError


def build_repair_prompt(previous_output: str, issues: List[dict], schema: Any, max_echo_chars: int = 2000) -> str:  # L3
    raise NotImplementedError


def check_llm_output(text: str, schema: Any) -> Any:  # L3
    raise NotImplementedError
