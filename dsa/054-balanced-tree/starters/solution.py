# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def is_balanced(root: Optional['TreeNode']) -> bool:  # L1, L2
    """L1 + L2. True if, at every node, the heights of the two subtrees differ by at most 1. L2: O(n), no recursion.
    """
    raise NotImplementedError


def balance_bst(root: Optional['TreeNode']) -> Optional['TreeNode']:  # L3
    """L3. Given a binary SEARCH tree, return a height-balanced BST with the same values (as short as possible).
    """
    raise NotImplementedError
