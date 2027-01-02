# Union-find with path compression and union by size: near-O(1) amortised per operation.
# L1/L2 valid_tree: a tree on n nodes has exactly n - 1 edges; with that many edges, "no cycle"
#    and "connected" are the same thing, so only check that no edge joins an existing set. O(n + E).
# L2 UnionFind: find / union / connected / components / component_size.
# L3 find_redundant_connection: the first edge that joins two already-connected nodes closes the
#    only cycle, and it is the cycle edge that appears last in the input. O(n).


def _is_int(x) -> bool:
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


class UnionFind:
    def __init__(self, n: int):
        if not _is_int(n) or n < 0:
            raise ValueError(f'bad size: {n}')
        n = int(n)
        self._parent = list(range(n))
        self._size = [1] * n
        self._sets = n

    def _check(self, x) -> int:
        if not _is_int(x) or not 0 <= x < len(self._parent):
            raise ValueError(f'element {x} is outside 0..{len(self._parent) - 1}')
        return int(x)

    def find(self, x: float) -> int:
        """The representative (root) of x's set.
        """
        x = self._check(x)
        parent = self._parent
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:  # path compression: point every node on the way at the root
            parent[x], x = root, parent[x]
        return root

    def union(self, a: int, b: int) -> bool:
        """Merge the sets of a and b. Returns False if they were already in the same set.
        """
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if self._size[ra] < self._size[rb]:  # hang the smaller tree under the larger one
            ra, rb = rb, ra
        self._parent[rb] = ra
        self._size[ra] += self._size[rb]
        self._sets -= 1
        return True

    def connected(self, a: int, b: float) -> bool:
        return self.find(a) == self.find(b)

    @property
    def components(self) -> int:
        """Number of separate sets.
        """
        return self._sets

    def component_size(self, x: int) -> int:
        """Number of elements in x's set.
        """
        return self._size[self.find(x)]


def valid_tree(n: int, edges: List[List[int]]) -> bool:
    if not _is_int(n) or n < 1:
        raise ValueError(f'n must be at least 1, got {n}')
    for a, b in edges:
        for x in (a, b):
            if not _is_int(x) or not 0 <= x < n:
                raise ValueError(f'node {x} is outside 0..{int(n) - 1}')
    if len(edges) != n - 1:
        return False
    uf = UnionFind(n)
    return all(uf.union(a, b) for a, b in edges)  # a False union means the edge closes a cycle


def find_redundant_connection(edges: List[List[int]]) -> List[int]:
    n = len(edges)
    if n == 0:
        raise ValueError('edges must not be empty')
    for a, b in edges:
        for x in (a, b):
            if not _is_int(x) or not 1 <= x <= n:
                raise ValueError(f'node {x} is outside 1..{n}')
    uf = UnionFind(n + 1)  # nodes are 1-based
    for a, b in edges:
        if not uf.union(a, b):
            return [a, b]
    raise ValueError('no redundant edge found')  # unreachable: n nodes and n edges contain a cycle
