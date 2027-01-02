# L1/L2: union-find over 1..n; the first edge joining two already-connected nodes
#        is the answer, O(n * α(n)).
# L3: find a node with two parents (candidate edges), then union-find skipping the later
#     candidate to see which edge really closes the cycle, O(n * α(n)).


def _validate(edges):
    n = len(edges)
    if n == 0:
        raise ValueError("edges must not be empty")
    for edge in edges:
        for x in edge:
            if isinstance(x, bool) or x != int(x) or x < 1 or x > n:
                raise ValueError(f"node {x} is out of range [1, {n}]")
    return n


class _DSU:
    def __init__(self, n):
        self.parent = list(range(n + 1))
        self.size = [1] * (n + 1)

    def find(self, x):
        parent = self.parent
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            parent[x], x = root, parent[x]
        return root

    def union(self, a, b):
        """False when a and b were already connected, i.e. the edge closes a cycle."""
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if self.size[ra] < self.size[rb]:
            ra, rb = rb, ra
        self.parent[rb] = ra
        self.size[ra] += self.size[rb]
        return True


def find_redundant_connection(edges: List[List[int]]) -> List[int]:
    n = _validate(edges)
    dsu = _DSU(n)
    for a, b in edges:
        if not dsu.union(int(a), int(b)):
            return [a, b]
    raise ValueError("no redundant edge: input is not a tree plus one edge")


def find_redundant_directed_connection(edges: List[List[int]]) -> List[int]:
    n = _validate(edges)
    # Step 1: a node with two parents gives two candidate edges.
    parent_edge = [-1] * (n + 1)
    first = second = -1
    for i, (_, child) in enumerate(edges):
        child = int(child)
        if parent_edge[child] == -1:
            parent_edge[child] = i
        else:
            first, second = parent_edge[child], i

    # Step 2: union everything except the later candidate, looking for a cycle.
    dsu = _DSU(n)
    for i, (u, v) in enumerate(edges):
        if i == second:
            continue
        if not dsu.union(int(u), int(v)):
            # Cycle remains without `second`: blame `first` if it exists, else this edge.
            return list(edges[i] if first == -1 else edges[first])
    return list(edges[second])
