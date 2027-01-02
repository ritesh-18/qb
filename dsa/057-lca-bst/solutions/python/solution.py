# L1/L2 lca_bst: walk down while both values are on the same side; the split point is the LCA. O(h) time, O(1) space.
# L3 lca_binary_tree: record parents in one iterative traversal, collect p's ancestors,
#    then climb from q to the first shared one. O(n).


def lca_bst(root: Optional['TreeNode'], p: int, q: int) -> Optional['TreeNode']:
    lo, hi = min(p, q), max(p, q)
    cur = root
    while cur:
        if hi < cur.val:
            cur = cur.left
        elif lo > cur.val:
            cur = cur.right
        else:
            return cur
    return None


def lca_binary_tree(root: Optional['TreeNode'], p: int, q: int) -> Optional['TreeNode']:
    if root is None:
        return None
    parent = {root: None}
    p_node = q_node = None
    stack = [root]
    while stack and (p_node is None or q_node is None):
        node = stack.pop()
        if node.val == p:
            p_node = node
        if node.val == q:
            q_node = node
        for child in (node.left, node.right):
            if child:
                parent[child] = node
                stack.append(child)
    if p_node is None or q_node is None:
        return None

    ancestors = set()
    cur = p_node
    while cur:
        ancestors.add(cur)
        cur = parent[cur]
    cur = q_node
    while cur not in ancestors:
        cur = parent[cur]
    return cur
