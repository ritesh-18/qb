# L1/L2 is_balanced: heights bottom-up in a children-first order, stopping at the first unbalanced node. O(n), no recursion.
# L3 balance_bst: iterative in-order gives the sorted values; building from the middle out gives minimal height.
#    O(n); the build recursion is only log2(n) deep.


def is_balanced(root: Optional['TreeNode']) -> bool:
    order = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    height = {}
    for node in reversed(order):
        l = height[node.left] if node.left else 0
        r = height[node.right] if node.right else 0
        if abs(l - r) > 1:
            return False
        height[node] = 1 + max(l, r)
    return True


def balance_bst(root: Optional['TreeNode']) -> Optional['TreeNode']:
    values = []
    stack = []
    cur = root
    while cur or stack:
        while cur:
            stack.append(cur)
            cur = cur.left
        node = stack.pop()
        values.append(node.val)
        cur = node.right

    def build(lo: int, hi: int) -> Optional['TreeNode']:
        if lo > hi:
            return None
        mid = (lo + hi) // 2
        return TreeNode(values[mid], build(lo, mid - 1), build(mid + 1, hi))

    return build(0, len(values) - 1)
