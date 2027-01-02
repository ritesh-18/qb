# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def lowest_common_ancestor(root: Optional['TreeNode'], p: 'TreeNode', q: 'TreeNode') -> 'TreeNode':  # L1
    """L1. Lowest common ancestor of nodes p and q (compared by reference). Both are guaranteed to be in the tree.
    """
    raise NotImplementedError


class LCAIndex:  # L2
    """L2. Preprocess once, then answer many LCA queries in O(log n) each.
    """
    def __init__(self, root: Optional['TreeNode']):
        pass

    def query(self, p: 'TreeNode', q: 'TreeNode') -> Optional['TreeNode']:
        """The LCA of p and q, or None if either node is not in the tree.
        """
        raise NotImplementedError


def lca_of_nodes(root: Optional['TreeNode'], nodes: List['TreeNode']) -> Optional['TreeNode']:  # L3
    """L3. LCA of every node in nodes. Null if the list is empty or any node is not in the tree.
    """
    raise NotImplementedError
