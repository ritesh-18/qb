# L1/L2 build_tree: iterative, O(n). Preorder gives nodes in creation order; the stack holds the path of nodes
#    whose right child isn't placed yet. While the stack top isn't the next inorder value, the next preorder value
#    is its left child. When it is, pop the finished nodes; the next value is the right child of the last popped.
# L3 build_tree_from_post_in: the mirror image. Postorder backwards is root, right, left and inorder backwards is
#    right, root, left, so run the same algorithm from the end with left and right swapped. O(n).


def _check_lengths(a: List[int], b: List[int]) -> None:
    if len(a) != len(b):
        raise ValueError(f"traversals have different lengths: {len(a)} and {len(b)}")


def _build(order: List[int], inorder: List[int], first: str, second: str) -> Optional['TreeNode']:
    if not order:
        return None
    root = TreeNode(order[0])
    stack = [root]
    in_idx = 0
    for val in order[1:]:
        child = TreeNode(val)
        parent = stack[-1]
        if parent.val != inorder[in_idx]:
            setattr(parent, first, child)
        else:
            while stack and stack[-1].val == inorder[in_idx]:
                parent = stack.pop()
                in_idx += 1
            setattr(parent, second, child)
        stack.append(child)
    return root


def build_tree(preorder: List[int], inorder: List[int]) -> Optional['TreeNode']:
    _check_lengths(preorder, inorder)
    return _build(preorder, inorder, "left", "right")


def build_tree_from_post_in(postorder: List[int], inorder: List[int]) -> Optional['TreeNode']:
    _check_lengths(postorder, inorder)
    return _build(postorder[::-1], inorder[::-1], "right", "left")
