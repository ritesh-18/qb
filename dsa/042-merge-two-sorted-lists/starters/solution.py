# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def merge_two_lists(a: Optional['ListNode'], b: Optional['ListNode']) -> Optional['ListNode']:  # L1, L2
    """L1 + L2: merge two lists that are each sorted ascending into one sorted list.
    Reuse the input nodes. On equal values, nodes from a come first (stable).
    L2: iterative, O(1) extra space, works on 200,000 + 200,000 nodes.
    """
    raise NotImplementedError


def sort_list(head: Optional['ListNode']) -> Optional['ListNode']:  # L3
    """L3: sort an unsorted list ascending in O(n log n), stable, reusing the nodes.
    """
    raise NotImplementedError
