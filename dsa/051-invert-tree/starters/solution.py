# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def invert_tree(root: Optional['TreeNode']) -> Optional['TreeNode']:  # L1, L2
    """L1 + L2. Mirrors the tree in place (swap every node's children) and returns the same root. L2: no recursion.
    """
    raise NotImplementedError


def inverted_copy(root: Optional['TreeNode']) -> Optional['TreeNode']:  # L3
    """L3. Returns a NEW mirrored tree. The input must not change.
    """
    raise NotImplementedError


def is_symmetric(root: Optional['TreeNode']) -> bool:  # L3
    """L3. True if the tree is a mirror image of itself around its centre.
    """
    raise NotImplementedError
