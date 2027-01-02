# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class TreeNode:
#       def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def kth_smallest(root: Optional['TreeNode'], k: int) -> int:  # L1, L2, L3
    """L1 + L2. The k-th smallest value (1-indexed). RangeError if k is not an integer in [1, n]. L2: O(h + k), no recursion.
    """
    raise NotImplementedError


class OrderStatisticTree:  # L3
    """L3. A BST that supports inserts, deletes and fast k-th smallest queries.
    """
    def __init__(self, values: Iterable[int] = None):
        pass

    @property
    def size(self) -> int:
        raise NotImplementedError

    def insert(self, val: int) -> bool:
        """Adds val. Returns False (and changes nothing) if it is already present.
        """
        raise NotImplementedError

    def delete(self, val: int) -> bool:
        """Removes val. Returns False if it was not present.
        """
        raise NotImplementedError

    def kth_smallest(self, k: int) -> int:
        """The k-th smallest value (1-indexed). RangeError if k is not an integer in [1, size].
        """
        raise NotImplementedError
