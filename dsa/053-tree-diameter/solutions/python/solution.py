# Heights bottom-up in a children-first order (reversed pre-order), no recursion.
# L1/L2 diameter_of_binary_tree: the longest path bends at some node: left height + right height edges. O(n).
# L3 diameter_path: remember the taller child of each node, pick the best bend, then walk down both sides. O(n).


def _children_first(root: Optional['TreeNode']) -> List['TreeNode']:
    order = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    order.reverse()
    return order


def _heights(order: List['TreeNode']) -> Dict['TreeNode', int]:
    height = {}
    for node in order:
        l = height[node.left] if node.left else 0
        r = height[node.right] if node.right else 0
        height[node] = 1 + max(l, r)
    return height


def diameter_of_binary_tree(root: Optional['TreeNode']) -> int:
    order = _children_first(root)
    height = _heights(order)
    best = 0
    for node in order:
        l = height[node.left] if node.left else 0
        r = height[node.right] if node.right else 0
        best = max(best, l + r)
    return best


def diameter_path(root: Optional['TreeNode']) -> List[int]:
    if root is None:
        return []
    order = _children_first(root)
    height = _heights(order)

    def h(node):
        return height[node] if node else 0

    bend, best = root, -1
    for node in order:
        if h(node.left) + h(node.right) > best:
            best = h(node.left) + h(node.right)
            bend = node

    def walk(node):
        vals = []
        while node:
            vals.append(node.val)
            node = node.left if h(node.left) >= h(node.right) else node.right
        return vals

    return walk(bend.left)[::-1] + [bend.val] + walk(bend.right)
