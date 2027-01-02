# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def max_depth(root: Optional['TreeNode']) -> int:  # L1, L2
    """L1 + L2. Number of nodes on the longest root-to-leaf path (0 for an empty tree). L2: no recursion.
    """
    raise NotImplementedError


def min_depth(root: Optional['TreeNode']) -> int:  # L3
    """L3. Number of nodes on the SHORTEST root-to-leaf path (0 for an empty tree). Stop early when you can.
    """
    raise NotImplementedError
