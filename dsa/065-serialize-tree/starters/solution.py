# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def serialize(root: Optional['TreeNode']) -> str:  # L1, L2
    """L1 + L2. Turns any binary tree into a string. You choose the format. L2: O(n), no recursion.
    """
    raise NotImplementedError


def deserialize(data: str) -> Optional['TreeNode']:  # L1
    """L1 + L2. Rebuilds the tree from the output of serialize.
    """
    raise NotImplementedError


def serialize_bst(root: Optional['TreeNode']) -> str:  # L3
    """L3. Compact format for a BST: preorder values joined by "," with no None markers ("" for an empty tree).
    """
    raise NotImplementedError


def deserialize_bst(data: str) -> Optional['TreeNode']:  # L3
    """L3. Rebuilds a BST from the output of serializeBST, in O(n).
    """
    raise NotImplementedError
