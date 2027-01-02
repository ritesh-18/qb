# Iterative DFS with an explicit stack (no recursion, safe for 100k-deep trees).
# L1/L2 invert_tree: O(n) time, O(h) extra space.
# L3 inverted_copy: O(n) time, builds the mirror side by side. is_symmetric: O(n), pairs outer/inner nodes.


def invert_tree(root: Optional['TreeNode']) -> Optional['TreeNode']:
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        node.left, node.right = node.right, node.left
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return root


def inverted_copy(root: Optional['TreeNode']) -> Optional['TreeNode']:
    if root is None:
        return None
    copy_root = TreeNode(root.val)
    stack = [(root, copy_root)]
    while stack:
        orig, copy = stack.pop()
        if orig.right:
            copy.left = TreeNode(orig.right.val)
            stack.append((orig.right, copy.left))
        if orig.left:
            copy.right = TreeNode(orig.left.val)
            stack.append((orig.left, copy.right))
    return copy_root


def is_symmetric(root: Optional['TreeNode']) -> bool:
    if root is None:
        return True
    stack = [(root.left, root.right)]
    while stack:
        a, b = stack.pop()
        if a is None and b is None:
            continue
        if a is None or b is None or a.val != b.val:
            return False
        stack.append((a.left, b.right))
        stack.append((a.right, b.left))
    return True
