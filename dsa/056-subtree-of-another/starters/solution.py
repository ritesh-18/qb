# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def is_subtree(root: Optional['TreeNode'], sub: Optional['TreeNode']) -> bool:  # L1, L2
    """L1 + L2. True if some node of root, together with ALL its descendants, is the same tree as sub. L2: O(n + m).
    """
    raise NotImplementedError


def find_duplicate_subtrees(root: Optional['TreeNode']) -> List['TreeNode']:  # L3
    """L3. One root node for every subtree shape (shape + values) that appears two or more times. Any order.
    """
    raise NotImplementedError
