# L1/L2: Dijkstra with a binary heap and lazy deletion, O((n + e) log e);
#        the answer is the largest shortest distance, or -1 if any node is unreachable.
# L3: same Dijkstra, also recording each node's predecessor; walk back from the target, O((n + e) log e).


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


def _check_n(n):
    if not _is_int(n) or n < 1:
        raise ValueError(f"n must be a positive integer, got {n}")
    return int(n)


def _check_node(x, n, what):
    if not _is_int(x) or x < 1 or x > n:
        raise ValueError(f"{what} {x} is out of range [1, {n}]")
    return int(x)


def _dijkstra(times, n, k):
    n = _check_n(n)
    k = _check_node(k, n, "start node")
    adj = [[] for _ in range(n + 1)]
    for u, v, w in times:
        u = _check_node(u, n, "node")
        v = _check_node(v, n, "node")
        if not (w >= 0) or not math.isfinite(w):
            raise ValueError(f"edge weight must be a finite number >= 0, got {w}")
        adj[u].append((v, w))

    inf = math.inf
    dist = [inf] * (n + 1)
    prev = [-1] * (n + 1)
    dist[k] = 0
    heap = [(0, k)]
    while heap:
        d, u = heappop(heap)
        if d > dist[u]:
            continue  # stale entry
        for v, w in adj[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd
                prev[v] = u
                heappush(heap, (nd, v))
    return dist, prev


def network_delay_time(times: List[List[float]], n: int, k: int) -> float:
    dist, _ = _dijkstra(times, n, k)
    worst = max(dist[1:])
    return -1 if worst == math.inf else worst


def shortest_path(times: List[List[float]], n: int, k: int, target: int) -> Optional[dict]:
    target = _check_node(target, _check_n(n), "target")
    dist, prev = _dijkstra(times, n, k)
    if dist[target] == math.inf:
        return None
    path = []
    v = target
    while v != -1:
        path.append(v)
        v = prev[v]
    return {"time": dist[target], "path": path[::-1]}
