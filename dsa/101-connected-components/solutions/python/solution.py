# L1/L2: union-find (union by size + iterative path compression), O((n + e) * α(n)).
# L3: one union-find fed edge by edge, recording the component count after each, O(e * α(n)).


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


class UnionFind:
    def __init__(self, n: int):
        if not _is_int(n) or n < 0:
            raise ValueError(f"n must be a non-negative integer, got {n}")
        n = int(n)
        self._parent = list(range(n))
        self._size = [1] * n
        self._count = n

    def _check(self, x):
        if not _is_int(x) or x < 0 or x >= len(self._parent):
            raise ValueError(f"node {x} is out of range [0, {len(self._parent)})")
        return int(x)

    def find(self, x: int) -> int:
        x = self._check(x)
        parent = self._parent
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:  # compress the path, no recursion
            parent[x], x = root, parent[x]
        return root

    def union(self, a: int, b: int) -> bool:
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if self._size[ra] < self._size[rb]:
            ra, rb = rb, ra
        self._parent[rb] = ra  # smaller tree goes under the larger
        self._size[ra] += self._size[rb]
        self._count -= 1
        return True

    def connected(self, a: int, b: int) -> bool:
        return self.find(a) == self.find(b)

    @property
    def count(self) -> int:
        return self._count


def count_components(n: int, edges: List[List[int]]) -> int:
    uf = UnionFind(n)
    for a, b in edges:
        uf.union(a, b)
    return uf.count


def components_after_each(n: int, edges: List[List[int]]) -> List[int]:
    uf = UnionFind(n)
    out = []
    for a, b in edges:
        uf.union(a, b)
        out.append(uf.count)
    return out
