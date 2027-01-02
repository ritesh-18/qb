# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def reverse_list(head: Optional['ListNode']) -> Optional['ListNode']:  # L1, L2
    """L1 + L2: reverse the whole list and return the new head. L2: iterative, O(1) extra space.
    """
    raise NotImplementedError


def reverse_between(head: Optional['ListNode'], left: int, right: int) -> Optional['ListNode']:  # L2
    """L2: reverse only positions left..right (1-indexed, inclusive) in one pass.
    left must be an integer >= 1 and right an integer >= left, else RangeError.
    If right is past the end, reverse up to the last node.
    """
    raise NotImplementedError


def is_palindrome(head: Optional['ListNode']) -> bool:  # L3
    """L3: is the list a palindrome? O(n) time, O(1) extra space, and the list must be unchanged afterwards.
    """
    raise NotImplementedError
