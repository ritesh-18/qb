# L1/L2 max_depth: iterative DFS carrying each node's depth. O(n) time, O(h) extra space.
# L3 min_depth: BFS level by level; the first leaf found is the shallowest, so we stop there. O(n) worst case.


def max_depth(root: Optional['TreeNode']) -> int:
    best = 0
    stack = [(root, 1)] if root else []
    while stack:
        node, depth = stack.pop()
        best = max(best, depth)
        if node.left:
            stack.append((node.left, depth + 1))
        if node.right:
            stack.append((node.right, depth + 1))
    return best


def min_depth(root: Optional['TreeNode']) -> int:
    if root is None:
        return 0
    queue = deque([(root, 1)])
    while queue:
        node, depth = queue.popleft()
        if node.left is None and node.right is None:
            return depth
        if node.left:
            queue.append((node.left, depth + 1))
        if node.right:
            queue.append((node.right, depth + 1))
    return 0
