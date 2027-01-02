# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def is_valid_bst(root: Optional['TreeNode']) -> bool:  # L1, L2
    """L1 + L2. True if the tree is a strict binary search tree (no duplicates). L2: O(n), no recursion.
    """
    raise NotImplementedError


def largest_bstsubtree(root: Optional['TreeNode']) -> int:  # L3
    """L3. Number of nodes in the largest subtree that is a valid BST.
    """
    raise NotImplementedError
