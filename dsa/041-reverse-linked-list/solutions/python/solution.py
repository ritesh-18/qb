# L1/L2: iterative reversal, pointing each node back at its predecessor -- O(n) time, O(1) space.
# L2 between: walk to the node before `left`, then head-insert the segment's nodes -- one pass.
# L3: find the middle, reverse the second half, compare, reverse it back -- O(n), O(1) space.


def reverse_list(head: Optional['ListNode']) -> Optional['ListNode']:
    prev = None
    cur = head
    while cur:
        cur.next, prev, cur = prev, cur, cur.next
    return prev


def reverse_between(head: Optional['ListNode'], left: float, right: int) -> Optional['ListNode']:
    if not float(left).is_integer() or not float(right).is_integer() or left < 1 or right < left:
        raise ValueError(f"invalid range {left}..{right}")
    dummy = ListNode(0, head)
    before = dummy
    for _ in range(int(left) - 1):
        if not before.next:
            return head  # left is past the end: nothing to reverse
        before = before.next
    first = before.next
    if not first:
        return head
    # head insertion: repeatedly move the node after `first` to the front of the segment
    for _ in range(int(right) - int(left)):
        moved = first.next
        if not moved:
            break
        first.next = moved.next
        moved.next = before.next
        before.next = moved
    return dummy.next


def is_palindrome(head: Optional['ListNode']) -> bool:
    if not head or not head.next:
        return True
    slow = fast = head  # slow stops at the middle (or the left middle)
    while fast.next and fast.next.next:
        slow = slow.next
        fast = fast.next.next
    second = reverse_list(slow.next)
    a, b, ok = head, second, True
    while b:
        if a.val != b.val:
            ok = False
            break
        a, b = a.next, b.next
    slow.next = reverse_list(second)  # restore the caller's list
    return ok
