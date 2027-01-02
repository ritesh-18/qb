# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def diameter_of_binary_tree(root: Optional['TreeNode']) -> int:  # L1, L2
    """L1 + L2. Number of EDGES on the longest path between any two nodes. L2: O(n), no recursion.
    """
    raise NotImplementedError


def diameter_path(root: Optional['TreeNode']) -> List[int]:  # L3
    """L3. The values along one longest path, from one end to the other ([] for an empty tree).
    """
    raise NotImplementedError
