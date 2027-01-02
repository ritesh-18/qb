# BFS level by level, always enqueueing children left to right; each level's values are
# written into place from the front or the back, so no per-level reverse or insert(0).
# L1/L2 zigzag_level_order: O(n). L3 zigzag_nary: the same BFS over node.children, O(n).


def _zigzag(root, children_of) -> List[List[int]]:
    result: List[List[int]] = []
    level = [root] if root is not None else []
    left_to_right = True
    while level:
        width = len(level)
        values = [0] * width
        nxt = []
        for i, node in enumerate(level):
            values[i if left_to_right else width - 1 - i] = node.val
            nxt.extend(c for c in children_of(node) if c is not None)
        result.append(values)
        level = nxt
        left_to_right = not left_to_right
    return result


def zigzag_level_order(root: Optional['TreeNode']) -> List[List[int]]:
    return _zigzag(root, lambda n: (n.left, n.right))


def zigzag_nary(root: Optional['NaryNode']) -> List[List[int]]:
    return _zigzag(root, lambda n: n.children or ())
