# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.


class InMemoryIndex:  # L1, L3
    def __init__(self):
        pass

    def upsert(self, key: str, tenant_id: str, vector: List[int]) -> None:
        raise NotImplementedError

    def remove(self, key: str) -> None:
        raise NotImplementedError

    def query(self, vector: List[int], k: int, filter: dict) -> List[dict]:
        """Returns {'key': str, 'tenantId': str, 'score': float}
        """
        raise NotImplementedError


class TenantStore:  # L1, L2, L3
    def __init__(self, opts: dict):
        pass

    def for_tenant(self, tenant_id: str) -> 'TenantHandle':
        raise NotImplementedError

    def set_quota(self, tenant_id: str, quota: 'Partial') -> None:
        raise NotImplementedError

    def audit_log(self, tenant_id: str = None) -> List[dict]:
        """Returns {'at': int, 'tenantId': str, 'action': str, 'detail': str}
        """
        raise NotImplementedError

    def purge_tenant(self, tenant_id: str) -> int:
        raise NotImplementedError
