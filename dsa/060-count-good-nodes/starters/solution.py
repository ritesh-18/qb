# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def good_nodes(root: Optional['TreeNode']) -> int:  # L1, L2
    """L1 + L2. Count nodes whose value is >= every value on the path from the root to them. L2: O(n), no recursion.
    """
    raise NotImplementedError


def good_nodes_with_k(root: Optional['TreeNode'], k: int) -> int:  # L3
    """L3. Count nodes that have AT MOST k ancestors with a strictly greater value.
    k = 0 is the same as goodNodes. Throws RangeError if k is negative or not an integer.
    """
    raise NotImplementedError
