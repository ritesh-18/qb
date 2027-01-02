# Post-order DP without recursion (children before parents via reversed preorder).
# gain(n)    = n.val + max(0, gain(left), gain(right))   -> a downward path a parent can extend
# through(n) = n.val + max(0, gain(left)) + max(0, gain(right))   -> a path that bends at n
# L1/L2 max_path_sum: O(n) time, O(n) space.
# L3 max_path_nodes: same pass, remembering which child each best downward path uses,
# then walking down both sides of the best bend node. O(n).


def _post_order(root: 'TreeNode') -> List['TreeNode']:
    order, stack = [], [root]
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    order.reverse()
    return order


def _analyse(root: Optional['TreeNode']):
    if root is None:
        raise ValueError('the tree is empty')
    gain: Dict[int, int] = {}
    nxt: Dict[int, Optional['TreeNode']] = {}
    best, top = -math.inf, root
    for node in _post_order(root):
        gl = max(0, gain[id(node.left)]) if node.left else 0
        gr = max(0, gain[id(node.right)]) if node.right else 0
        through = node.val + gl + gr
        if through > best:
            best, top = through, node
        if gl >= gr and gl > 0:
            gain[id(node)], nxt[id(node)] = node.val + gl, node.left
        elif gr > 0:
            gain[id(node)], nxt[id(node)] = node.val + gr, node.right
        else:
            gain[id(node)], nxt[id(node)] = node.val, None
    return best, top, gain, nxt


def max_path_sum(root: Optional['TreeNode']) -> int:
    return _analyse(root)[0]


def max_path_nodes(root: Optional['TreeNode']) -> List['TreeNode']:
    _, top, gain, nxt = _analyse(root)

    def down(start: Optional['TreeNode']) -> List['TreeNode']:
        out = []
        if start is None or gain[id(start)] <= 0:
            return out
        node = start
        while node is not None:
            out.append(node)
            node = nxt[id(node)]
        return out

    return down(top.left)[::-1] + [top] + down(top.right)
