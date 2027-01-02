# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Provided for you (already defined; do not redefine):
#   class ListNode:
#       def __init__(self, val=0, next=None): self.val, self.next
#
# The tests use their own helpers (fromArray, toArray); you don't need to write them.


def merge_klists(lists: List[Optional['ListNode']]) -> Optional['ListNode']:  # L1, L2
    """L1 + L2: merge k sorted lists into one sorted list by relinking the existing nodes.
    L2: O(N log k) time, where N is the total number of nodes.
    """
    raise NotImplementedError


def merge_sorted_streams(streams: List[Iterable[int]]) -> Iterator[int]:  # L3
    """L3: lazily merge k sorted (possibly infinite) iterables into one sorted stream.
    """
    raise NotImplementedError
