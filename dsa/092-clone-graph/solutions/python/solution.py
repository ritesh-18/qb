# BFS with a dict from original node to its copy. The dict is both the "visited" set and the
# lookup table; a copy is registered before its neighbours are wired, so cycles stop there.
# L1/L2 clone_graph: O(V + E) time and space, iterative so deep graphs are fine.
# L3 clone_graphs: one shared dict for every start node, so shared parts are copied once.


def clone_graph(node: Optional['GraphNode']) -> Optional['GraphNode']:
    if node is None:
        return None
    return clone_graphs([node])[0]


def clone_graphs(nodes: List['GraphNode']) -> List['GraphNode']:
    copies: Dict[GraphNode, GraphNode] = {}
    queue: deque = deque()

    def copy_of(original: 'GraphNode') -> 'GraphNode':
        copy = copies.get(original)
        if copy is None:
            copy = GraphNode(original.val)
            copies[original] = copy
            queue.append(original)
        return copy

    result = [copy_of(n) for n in nodes]
    while queue:
        original = queue.popleft()
        copies[original].neighbors = [copy_of(n) for n in original.neighbors]  # keeps neighbour order
    return result
