# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def reorder_list(head: Optional['ListNode']) -> None:  # L1, L2, L3
    """L1 + L2: rearrange L0 → L1 → ... → Ln into L0 → Ln → L1 → Ln-1 → L2 → ...
    In place: the head stays the head, so nothing is returned.
    L2: relink nodes (don't swap values), O(1) extra space, no recursion.
    """
    raise NotImplementedError


def unreorder_list(head: Optional['ListNode']) -> None:  # L3
    """L3: undo reorderList. Given a reordered list, restore the original order in place. O(n), O(1) extra space.
    """
    raise NotImplementedError
