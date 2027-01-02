# L1/L2 good_nodes: iterative DFS carrying the largest value seen on the path so far. O(n).
# L3 good_nodes_with_k: keep the current root-to-node path's values in a Fenwick tree indexed by value rank.
#    Ancestors greater than v = path size - (path values <= v). Add on the way down, remove on the way up.
#    O(n log n), no recursion.


def good_nodes(root: Optional['TreeNode']) -> int:
    if root is None:
        return 0
    count = 0
    stack = [(root, root.val)]
    while stack:
        node, max_above = stack.pop()
        if node.val >= max_above:
            count += 1
        next_max = max(max_above, node.val)
        if node.left:
            stack.append((node.left, next_max))
        if node.right:
            stack.append((node.right, next_max))
    return count


def good_nodes_with_k(root: Optional['TreeNode'], k: float) -> int:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 0:
        raise ValueError(f"k must be a non-negative integer, got {k}")
    if root is None:
        return 0

    values = []
    walk = [root]
    while walk:
        node = walk.pop()
        values.append(node.val)
        if node.left:
            walk.append(node.left)
        if node.right:
            walk.append(node.right)
    rank = {v: i + 1 for i, v in enumerate(sorted(set(values)))}

    tree = [0] * (len(rank) + 1)

    def add(i: int, delta: int) -> None:
        while i < len(tree):
            tree[i] += delta
            i += i & -i

    def prefix(i: int) -> int:
        s = 0
        while i > 0:
            s += tree[i]
            i -= i & -i
        return s

    path_size = 0
    count = 0
    stack = [(root, False)]  # (node, leaving?) — each node is pushed once to enter and once to leave
    while stack:
        node, leaving = stack.pop()
        r = rank[node.val]
        if leaving:
            add(r, -1)
            path_size -= 1
            continue
        if path_size - prefix(r) <= k:
            count += 1
        add(r, 1)
        path_size += 1
        stack.append((node, True))
        if node.right:
            stack.append((node.right, False))
        if node.left:
            stack.append((node.left, False))
    return count
