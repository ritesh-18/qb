# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def is_same_tree(p: Optional['TreeNode'], q: Optional['TreeNode']) -> bool:  # L1, L2
    """L1 + L2. True if both trees have the same shape and the same value at every position. L2: no recursion.
    """
    raise NotImplementedError


def flip_equiv(p: Optional['TreeNode'], q: Optional['TreeNode']) -> bool:  # L3
    """L3. True if q can be made equal to p by swapping the children of any number of nodes. Values are unique.
    """
    raise NotImplementedError
