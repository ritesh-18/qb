# L1/L2: dense Prim's algorithm on the implicit complete graph, O(n^2) time, O(n) memory
#        (no edge list). best[v] = cheapest cable from v to the tree so far.
# L3: label points by union-find over the free cables; points in the same group as the
#     newly added point link at cost 0, then the same dense Prim, O(n^2 + e * α(n)).


def _validate(points):
    for x, y in points:
        if not (math.isfinite(x) and math.isfinite(y)):
            raise ValueError(f"coordinates must be finite numbers, got [{x}, {y}]")


def _dense_prim(points, group=None):
    n = len(points)
    if n <= 1:
        return 0
    # Points outside the tree, kept in parallel lists; the chosen one is swapped out each round.
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    gs = list(group) if group is not None else [0] * n
    best = [math.inf] * n
    best[0] = 0
    total = 0
    while best:
        i = best.index(min(best))
        total += best[i]
        ux, uy, gu = xs[i], ys[i], gs[i]
        for arr in (xs, ys, gs, best):  # swap-remove point i
            arr[i] = arr[-1]
            arr.pop()
        if group is None:
            best = [min(b, abs(ux - x) + abs(uy - y)) for b, x, y in zip(best, xs, ys)]
        else:
            best = [
                0 if g == gu else min(b, abs(ux - x) + abs(uy - y))
                for b, x, y, g in zip(best, xs, ys, gs)
            ]
    return total


def min_cost_connect_points(points: List[List[float]]) -> int:
    _validate(points)
    return _dense_prim(points)


def min_cost_with_existing(points: List[List[float]], existing: List[List[int]]) -> int:
    _validate(points)
    n = len(points)
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]  # path halving
            x = parent[x]
        return x

    for pair in existing:
        for i in pair:
            if isinstance(i, bool) or i != int(i) or i < 0 or i >= n:
                raise ValueError(f"point index {i} is out of range [0, {n})")
        a, b = int(pair[0]), int(pair[1])
        parent[find(a)] = find(b)
    return _dense_prim(points, [find(i) for i in range(n)])
