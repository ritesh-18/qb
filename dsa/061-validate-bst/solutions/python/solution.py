# L1/L2 is_valid_bst: an iterative in-order walk of a BST must visit values in strictly increasing order. O(n).
# L3 largest_bstsubtree: post-order (children first, no recursion). Each subtree reports whether it is a BST,
#    its size and its value range, so the parent decides in O(1). O(n).


def is_valid_bst(root: Optional['TreeNode']) -> bool:
    stack = []
    node = root
    prev = None
    while node or stack:
        while node:
            stack.append(node)
            node = node.left
        top = stack.pop()
        if prev is not None and top.val <= prev:
            return False
        prev = top.val
        node = top.right
    return True


def largest_bstsubtree(root: Optional['TreeNode']) -> int:
    order = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)

    empty = (True, 0, math.inf, -math.inf)  # (is_bst, size, min, max)
    info = {}
    best = 0
    for node in reversed(order):
        l_bst, l_size, l_min, l_max = info[node.left] if node.left else empty
        r_bst, r_size, r_min, r_max = info[node.right] if node.right else empty
        if l_bst and r_bst and l_max < node.val < r_min:
            size = l_size + r_size + 1
            best = max(best, size)
            info[node] = (True, size, min(l_min, node.val), max(r_max, node.val))
        else:
            info[node] = (False, 0, 0, 0)
    return best
