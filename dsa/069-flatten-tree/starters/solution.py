# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def flatten(root: Optional['TreeNode']) -> None:  # L1, L2
    """L1 + L2. Flattens the tree in place into a "linked list" in preorder, using right as next and left = None. L2: O(1) extra space.
    """
    raise NotImplementedError


def tree_to_doubly_list(root: Optional['TreeNode']) -> Optional['TreeNode']:  # L3
    """L3. Turns a BST into a sorted, circular, doubly linked list in place (left = prev, right = next). Returns the smallest node.
    """
    raise NotImplementedError
