# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def path_sum(root: Optional['TreeNode'], target: int) -> List[List[int]]:  # L1, L2
    """L1 + L2. Every root-to-leaf path whose values add up to target, left to right. L2: O(n + output), no recursion.
    """
    raise NotImplementedError


def count_path_sums(root: Optional['TreeNode'], target: int) -> int:  # L3
    """L3. How many downward paths (any start node, any end node below it) add up to target.
    """
    raise NotImplementedError
