# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def right_side_view(root: Optional['TreeNode']) -> List[int]:  # L1, L2
    """L1 + L2. The value you'd see on each level looking at the tree from the right, top to bottom. L2: O(n), no recursion.
    """
    raise NotImplementedError


def vertical_order(root: Optional['TreeNode']) -> List[List[int]]:  # L3
    """L3. Values grouped by column, leftmost column first; within a column top to bottom, ties left to right.
    """
    raise NotImplementedError
