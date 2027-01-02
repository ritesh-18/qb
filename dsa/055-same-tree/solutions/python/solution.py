# L1/L2 is_same_tree: compare node pairs from an explicit stack. O(n) time, no recursion.
# L3 flip_equiv: same pairing, but when the left children don't line up, pair them crosswise instead. O(n).


def is_same_tree(p: Optional['TreeNode'], q: Optional['TreeNode']) -> bool:
    stack = [(p, q)]
    while stack:
        a, b = stack.pop()
        if a is None and b is None:
            continue
        if a is None or b is None or a.val != b.val:
            return False
        stack.append((a.left, b.left))
        stack.append((a.right, b.right))
    return True


def flip_equiv(p: Optional['TreeNode'], q: Optional['TreeNode']) -> bool:
    def val(node):
        return None if node is None else node.val

    stack = [(p, q)]
    while stack:
        a, b = stack.pop()
        if a is None and b is None:
            continue
        if a is None or b is None or a.val != b.val:
            return False
        if val(a.left) == val(b.left) and val(a.right) == val(b.right):
            stack.append((a.left, b.left))
            stack.append((a.right, b.right))
        else:
            stack.append((a.left, b.right))
            stack.append((a.right, b.left))
    return True
