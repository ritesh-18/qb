# L1/L2: find the middle, reverse the second half, weave the halves -- O(n) time, O(1) space.
# L3: undo it: even positions are the first half in order, odd positions the second half
#     reversed; unzip them, reverse the odd chain, append it -- O(n) time, O(1) space.


def _reverse(head: Optional['ListNode']) -> Optional['ListNode']:
    prev = None
    while head:
        head.next, prev, head = prev, head, head.next
    return prev


def reorder_list(head: Optional['ListNode']) -> None:
    if not head or not head.next:
        return
    slow = fast = head  # slow ends the first half (which gets the extra node)
    while fast.next and fast.next.next:
        slow = slow.next
        fast = fast.next.next
    second = _reverse(slow.next)
    slow.next = None
    first = head
    while second:
        first_next, second_next = first.next, second.next
        first.next = second
        second.next = first_next
        first, second = first_next, second_next


def unreorder_list(head: Optional['ListNode']) -> None:
    if not head or not head.next:
        return
    odd_head = head.next
    even, odd = head, odd_head
    while odd.next:
        even.next = odd.next
        even = odd.next
        odd.next = even.next
        if not odd.next:
            break
        odd = odd.next
    odd.next = None
    even.next = _reverse(odd_head)
