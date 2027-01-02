# L1/L2: build "comes before" edges from ADJACENT word pairs only (first differing letter),
#        then Kahn's topological sort; O(total characters + 26^2).
# L3: Kahn's algorithm with a min-heap so the smallest ready letter goes next; the order is
#     unique exactly when no step ever has two ready letters.

_A = ord("a")


def _build_graph(words):
    """Returns (present, adj, indegree), or None if a word is followed by its own strict prefix."""
    present = [False] * 26
    for w in words:
        for ch in w:
            c = ord(ch) - _A
            if not 0 <= c < 26:
                raise ValueError(f"words may contain only a-z, got {w!r}")
            present[c] = True
    adj = [set() for _ in range(26)]
    indegree = [0] * 26
    for a, b in zip(words, words[1:]):
        for x, y in zip(a, b):
            if x != y:
                x, y = ord(x) - _A, ord(y) - _A
                if y not in adj[x]:
                    adj[x].add(y)
                    indegree[y] += 1
                break
        else:
            if len(a) > len(b):
                return None  # "abc" before "ab" is impossible in any order
    return present, adj, indegree


def alien_order(words: List[str]) -> str:
    graph = _build_graph(words)
    if graph is None:
        return ""
    present, adj, indegree = graph
    queue = deque(c for c in range(26) if present[c] and indegree[c] == 0)
    out = []
    while queue:
        c = queue.popleft()
        out.append(chr(_A + c))
        for d in adj[c]:
            indegree[d] -= 1
            if indegree[d] == 0:
                queue.append(d)
    return "".join(out) if len(out) == sum(present) else ""  # a shortfall means a cycle


def alien_order_details(words: List[str]) -> dict:
    graph = _build_graph(words)
    if graph is None:
        return {"order": "", "unique": False}
    present, adj, indegree = graph
    ready = [c for c in range(26) if present[c] and indegree[c] == 0]
    heapify(ready)
    out = []
    unique = True
    while ready:
        if len(ready) > 1:
            unique = False  # two letters could go next, so two orders exist
        c = heappop(ready)
        out.append(chr(_A + c))
        for d in adj[c]:
            indegree[d] -= 1
            if indegree[d] == 0:
                heappush(ready, d)
    if len(out) != sum(present):
        return {"order": "", "unique": False}
    return {"order": "".join(out), "unique": unique}
