# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def build_tree(preorder: List[int], inorder: List[int]) -> Optional['TreeNode']:  # L1, L2, L3
    """L1 + L2. Rebuilds the tree from its preorder and inorder traversals (distinct values). L2: O(n), no recursion.
    """
    raise NotImplementedError


def build_tree_from_post_in(postorder: List[int], inorder: List[int]) -> Optional['TreeNode']:  # L3
    """L3. Rebuilds the tree from its postorder and inorder traversals (distinct values).
    """
    raise NotImplementedError
