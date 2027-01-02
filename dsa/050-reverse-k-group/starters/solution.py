# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def reverse_kgroup(head: Optional['ListNode'], k: int) -> Optional['ListNode']:  # L1, L2
    """L1 + L2: reverse the nodes in each consecutive group of k, counting from the head.
    A final group shorter than k keeps its order. k must be an integer >= 1 (else RangeError).
    L2: relink nodes (don't swap values), O(1) extra space, no recursion.
    """
    raise NotImplementedError


def reverse_kgroup_from_end(head: Optional['ListNode'], k: int) -> Optional['ListNode']:  # L3
    """L3: same, but groups are counted from the TAIL, so the short group is at the front.
    """
    raise NotImplementedError
