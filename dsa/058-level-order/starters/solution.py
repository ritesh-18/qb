# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def level_order(root: Optional['TreeNode']) -> List[List[int]]:  # L1, L2
    """L1 + L2. Values level by level, each level left to right. L2: O(n), works for 100,000-deep and very wide trees.
    """
    raise NotImplementedError


def zigzag_level_order(root: Optional['TreeNode']) -> List[List[int]]:  # L3
    """L3. Like levelOrder, but level 0 goes left to right, level 1 right to left, and so on.
    """
    raise NotImplementedError
