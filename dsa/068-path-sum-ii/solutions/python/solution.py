# L1/L2 path_sum: backtracking DFS with an explicit stack and one shared path list.
# A None entry on the stack means "leave the node": pop it off the path. The path is copied
# only when a leaf matches, so the cost is O(n + total output size), no recursion.
# L3 count_path_sums: prefix sums along the current root-to-node path. A downward path ending
# here hits target when some earlier prefix equals (prefix - target). O(n) time.

_LEAVE = None


def path_sum(root: Optional['TreeNode'], target: int) -> List[List[int]]:
    result: List[List[int]] = []
    path: List[int] = []
    total = 0
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        if node is _LEAVE:
            total -= path.pop()
            continue
        path.append(node.val)
        total += node.val
        stack.append(_LEAVE)
        if node.left is None and node.right is None:
            if total == target:
                result.append(path[:])
            continue
        if node.right:  # right first so the left subtree comes out first
            stack.append(node.right)
        if node.left:
            stack.append(node.left)
    return result


def count_path_sums(root: Optional['TreeNode'], target: int) -> int:
    if root is None:
        return 0
    seen = Counter({0: 1})  # prefix sums on the current path only
    count = 0
    stack = [(root, 0, False)]
    while stack:
        node, prefix, leaving = stack.pop()
        here = prefix + node.val
        if leaving:
            seen[here] -= 1
            continue
        count += seen[here - target]
        seen[here] += 1
        stack.append((node, prefix, True))
        if node.right:
            stack.append((node.right, here, False))
        if node.left:
            stack.append((node.left, here, False))
    return count
