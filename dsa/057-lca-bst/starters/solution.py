# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def lca_bst(root: Optional['TreeNode'], p: int, q: int) -> Optional['TreeNode']:  # L1, L2
    """L1 + L2. LCA of the nodes with values p and q in a BST (both are present). L2: O(h) time, O(1) extra space.
    """
    raise NotImplementedError


def lca_binary_tree(root: Optional['TreeNode'], p: int, q: int) -> Optional['TreeNode']:  # L3
    """L3. LCA in an ordinary binary tree (not a BST) with unique values. None if p or q is not in the tree.
    """
    raise NotImplementedError
