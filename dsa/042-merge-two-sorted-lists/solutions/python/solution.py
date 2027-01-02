# L1/L2: iterative merge behind a dummy head, reusing the nodes; '<=' keeps it stable --
#        O(m + n) time, O(1) extra space.
# L3: top-down merge sort -- split with slow/fast pointers, sort halves, merge -- O(n log n),
#     recursion depth only O(log n).


def merge_two_lists(a: Optional['ListNode'], b: Optional['ListNode']) -> Optional['ListNode']:
    dummy = tail = ListNode()
    while a and b:
        if a.val <= b.val:  # equal values: a first (stable)
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b  # the rest is already sorted
    return dummy.next


def sort_list(head: Optional['ListNode']) -> Optional['ListNode']:
    if not head or not head.next:
        return head
    slow = fast = head
    while fast.next and fast.next.next:
        slow = slow.next
        fast = fast.next.next
    right = slow.next
    slow.next = None  # cut the list in two
    return merge_two_lists(sort_list(head), sort_list(right))
