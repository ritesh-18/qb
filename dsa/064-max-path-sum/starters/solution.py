# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def max_path_sum(root: Optional['TreeNode']) -> int:  # L1, L2
    """L1 + L2. The largest sum of any path (at least one node). RangeError for an empty tree. L2: O(n), no recursion.
    """
    raise NotImplementedError


def max_path_nodes(root: Optional['TreeNode']) -> List['TreeNode']:  # L3
    """L3. The nodes of one best path, in order from one end to the other. RangeError for an empty tree.
    """
    raise NotImplementedError
