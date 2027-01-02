# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


def accounts_merge(accounts: List[List[str]]) -> List[List[str]]:  # L1, L2
    """L1 + L2: each account is [name, ...emails]. Returns merged accounts as [name, ...sorted emails].
    """
    raise NotImplementedError


class AccountIndex:  # L3
    def __init__(self):
        pass

    def add(self, name: str, emails: List[str]) -> None:
        raise NotImplementedError

    def account_of(self, email: str) -> Optional[List[str]]:
        raise NotImplementedError

    @property
    def count(self) -> int:
        raise NotImplementedError

    def snapshot(self) -> List[List[str]]:
        raise NotImplementedError
