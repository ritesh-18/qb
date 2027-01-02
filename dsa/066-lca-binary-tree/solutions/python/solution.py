# L1 lowest_common_ancestor: BFS parent map, then walk p's ancestors into a set and climb from q
# until hitting one. Iterative, O(n) time and space. Nodes are compared by identity.
# L2 LCAIndex: binary lifting. up[j][i] is the 2^j-th ancestor of node i (or -1).
# O(n log n) preprocessing, O(log n) per query.
# L3 lca_of_nodes: iterative post-order counting targets per subtree; the first node
# (bottom-up) whose subtree holds all targets is the LCA. O(n).


def lowest_common_ancestor(root: Optional['TreeNode'], p: 'TreeNode', q: 'TreeNode') -> 'TreeNode':
    parent: Dict[int, Optional['TreeNode']] = {}
    if root is not None:
        parent[id(root)] = None
        queue = deque([root])
        while queue and (id(p) not in parent or id(q) not in parent):
            node = queue.popleft()
            for child in (node.left, node.right):
                if child:
                    parent[id(child)] = node
                    queue.append(child)
    if id(p) not in parent or id(q) not in parent:
        raise ValueError('p and q must both be in the tree')
    ancestors = set()
    node = p
    while node is not None:
        ancestors.add(id(node))
        node = parent[id(node)]
    node = q
    while id(node) not in ancestors:
        node = parent[id(node)]
    return node


class LCAIndex:
    def __init__(self, root: Optional['TreeNode']):
        self._id: Dict[int, int] = {}
        self._nodes: List['TreeNode'] = []
        self._depth: List[int] = []
        parent: List[int] = []
        if root is not None:
            self._id[id(root)] = 0
            self._nodes.append(root)
            self._depth.append(0)
            parent.append(-1)
            h = 0
            while h < len(self._nodes):  # BFS: parents get ids before children
                node = self._nodes[h]
                for child in (node.left, node.right):
                    if child:
                        self._id[id(child)] = len(self._nodes)
                        self._nodes.append(child)
                        self._depth.append(self._depth[h] + 1)
                        parent.append(h)
                h += 1
        size = len(self._nodes)
        self._up = [parent]
        for _ in range(1, max(1, (size - 1).bit_length())):
            prev = self._up[-1]
            self._up.append([-1 if m == -1 else prev[m] for m in prev])

    def query(self, p: 'TreeNode', q: 'TreeNode') -> Optional['TreeNode']:
        a, b = self._id.get(id(p)), self._id.get(id(q))
        if a is None or b is None:
            return None
        if self._depth[a] < self._depth[b]:
            a, b = b, a
        diff, j = self._depth[a] - self._depth[b], 0
        while diff:
            if diff & 1:
                a = self._up[j][a]
            diff >>= 1
            j += 1
        if a == b:
            return self._nodes[a]
        for level in reversed(self._up):
            if level[a] != level[b]:
                a, b = level[a], level[b]
        return self._nodes[self._up[0][a]]


def lca_of_nodes(root: Optional['TreeNode'], nodes: List['TreeNode']) -> Optional['TreeNode']:
    targets = {id(n) for n in nodes}
    if root is None or not targets:
        return None
    order, stack = [], [root]
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    count: Dict[int, int] = {}
    for node in reversed(order):  # children before parents
        c = (id(node) in targets) + (count[id(node.left)] if node.left else 0) \
            + (count[id(node.right)] if node.right else 0)
        if c == len(targets):
            return node
        count[id(node)] = c
    return None
