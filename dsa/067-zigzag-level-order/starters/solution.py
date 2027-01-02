# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#   class NaryNode:
#       def __init__(self, val, children=None): self.val, self.children
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def zigzag_level_order(root: Optional['TreeNode']) -> List[List[int]]:  # L1, L2
    """L1 + L2. Level order, alternating left→right and right→left, starting left→right. L2: O(n).
    """
    raise NotImplementedError


def zigzag_nary(root: Optional['NaryNode']) -> List[List[int]]:  # L3
    """L3. The same zigzag for an N-ary tree.
    """
    raise NotImplementedError
