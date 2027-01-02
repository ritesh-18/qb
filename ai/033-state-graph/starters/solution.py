# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: START, END (define them yourself if you need them).


def append_reducer(current: Optional[List[Any]], update: Optional[List[Any]]) -> List[Any]:  # L2, L3
    raise NotImplementedError


class MemoryCheckpointer:  # L3
    def __init__(self):
        pass

    def put(self, thread_id: str, cp: dict) -> None:
        raise NotImplementedError

    def list(self, thread_id: str) -> List[dict]:
        """Returns {'step': int, 'state': Any, 'next': str}
        """
        raise NotImplementedError

    def clear(self, thread_id: str) -> None:
        raise NotImplementedError


class StateGraph:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        pass

    def add_node(self, name: str, fn: Callable[[Any], Any]) -> 'StateGraph':
        return self

    def add_edge(self, from_: str, to: str) -> 'StateGraph':
        return self

    def add_conditional_edges(self, from_: str, router: Callable[[Any], str], path_map: Dict[str, str] = None) -> 'StateGraph':
        return self

    def compile(self, opts: dict = None) -> 'CompiledGraph':
        raise NotImplementedError


class CompiledGraph:
    def __init__(self):
        pass

    def invoke(self, input: Any, opts: dict = None) -> Any:
        raise NotImplementedError

    def resume(self, thread_id: str, opts: dict = None) -> Any:
        raise NotImplementedError

    def get_history(self, thread_id: str) -> List[dict]:
        """Returns {'step': int, 'state': Any, 'next': str}
        """
        raise NotImplementedError
