# L1/L2 flatten: O(n) time, O(1) extra space, no recursion (Morris-style rewiring).
# The rightmost node of cur.left is the last node visited before cur.right in preorder:
# hang cur.right there, move the left subtree to the right, continue down the right spine.
# L3 tree_to_doubly_list: iterative in-order walk linking each node to the previous one,
# then closing the circle between the last and the first. O(n) time, O(h) stack.


def flatten(root: Optional['TreeNode']) -> None:
    cur = root
    while cur is not None:
        if cur.left is not None:
            pre = cur.left
            while pre.right is not None:
                pre = pre.right
            pre.right = cur.right
            cur.right = cur.left
            cur.left = None
        cur = cur.right


def tree_to_doubly_list(root: Optional['TreeNode']) -> Optional['TreeNode']:
    if root is None:
        return None
    stack: List['TreeNode'] = []
    node, first, prev = root, None, None
    while node is not None or stack:
        while node is not None:
            stack.append(node)
            node = node.left
        cur = stack.pop()
        node = cur.right  # read before cur.right is overwritten
        if prev is None:
            first = cur
        else:
            prev.right = cur
            cur.left = prev
        prev = cur
    first.left = prev
    prev.right = first
    return first
