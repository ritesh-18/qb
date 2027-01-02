# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class RandomNode:
#       def __init__(self, val=0, next=None, random=None): self.val, self.next, self.random
#   class RandomTreeNode:
#       def __init__(self, val=0, left=None, right=None, random=None): self.val, self.left, self.right, self.random
#
# The tests use their own helpers (fromPairs, toPairs, describeTree); you don't need to write them.


def copy_random_list(head: Optional['RandomNode']) -> Optional['RandomNode']:  # L1, L2
    """L1 + L2: return a deep copy of the list. The copy has new nodes only; its next and
    random pointers point into the copy, never into the original.
    L2: O(1) extra space besides the copy itself (no Map), no recursion,
    and the original list must be exactly as it was when you return.
    """
    raise NotImplementedError


def copy_random_tree(root: Optional['RandomTreeNode']) -> Optional['RandomTreeNode']:  # L3
    """L3: deep copy a binary tree whose nodes also have a random pointer to any node in the tree (or None).
    """
    raise NotImplementedError
