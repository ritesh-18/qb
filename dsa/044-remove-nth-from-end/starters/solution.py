# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def remove_nth_from_end(head: Optional['ListNode'], n: int) -> Optional['ListNode']:  # L1, L2
    """L1: remove the n-th node from the end (n = 1 is the last node) and return the new head.
    n must be an integer with 1 <= n <= length, else RangeError (and the list is left unchanged).
    """
    raise NotImplementedError


def kth_from_end(source: Iterable[Any], k: int) -> Any:  # L2
    """L2: return the k-th item from the end of a sequence you can read only once.
    One pass, O(k) memory. RangeError if k is not an integer >= 1 or the sequence has fewer than k items.
    """
    raise NotImplementedError


def swap_nodes(head: Optional['ListNode'], k: int) -> Optional['ListNode']:  # L3
    """L3: swap the k-th node from the start with the k-th node from the end by relinking nodes
    (not by swapping values). Returns the new head. RangeError unless 1 <= k <= length (integer).
    """
    raise NotImplementedError
