# L1/L2: iterative Hierholzer's algorithm. Destinations are sorted descending so pop() gives
#        the smallest; airports are emitted when they run out of tickets, giving the route
#        in reverse. O(E log E) time, no recursion.
# L3: pick the start from degree balance (out - in = +1, or the smallest airport for a
#     circuit), reject impossible balances, then the same Hierholzer walk, O(E log E).


def _build_graph(tickets):
    graph = defaultdict(list)
    for frm, to in tickets:
        graph[frm].append(to)
    for dests in graph.values():
        dests.sort(reverse=True)
    return graph


def _hierholzer(graph, start):
    stack, route = [start], []
    while stack:
        dests = graph.get(stack[-1])
        if dests:
            stack.append(dests.pop())
        else:
            route.append(stack.pop())
    return route[::-1]


def find_itinerary(tickets: List[List[str]]) -> List[str]:
    route = _hierholzer(_build_graph(tickets), "JFK")
    if len(route) != len(tickets) + 1:
        raise RuntimeError("no itinerary from JFK uses every ticket")
    return route


def find_euler_path(tickets: List[List[str]]) -> Optional[List[str]]:
    if not tickets:
        return []
    balance = defaultdict(int)  # out-degree minus in-degree
    for frm, to in tickets:
        balance[frm] += 1
        balance[to] -= 1
    starts = [a for a, b in balance.items() if b == 1]
    ends = [a for a, b in balance.items() if b == -1]
    if any(abs(b) > 1 for b in balance.values()) or len(starts) > 1 or len(starts) != len(ends):
        return None
    # A circuit can start anywhere; the smallest airport gives the smallest itinerary.
    start = starts[0] if starts else min(frm for frm, _ in tickets)
    route = _hierholzer(_build_graph(tickets), start)
    return route if len(route) == len(tickets) + 1 else None  # shorter: disconnected tickets
