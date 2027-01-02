# L1/L2: for each full group of k after `group_prev`, reverse it onto the node after the group,
#        then hook it back in -- O(n) time, O(1) space, no recursion.
# L3: counting from the tail, the short group (n % k nodes) is at the front: skip it, then
#     every remaining group is full -- O(n).


def _check_k(k) -> None:
    if not float(k).is_integer() or k < 1:
        raise ValueError(f"k must be an integer >= 1, got {k}")


def _reverse_groups_after(before: 'ListNode', k: int) -> None:
    group_prev = before
    while True:
        kth = group_prev
        for _ in range(k):  # find the last node of the next group, if it is full
            kth = kth.next
            if not kth:
                return  # fewer than k nodes left: leave them
        group_next = kth.next
        first = group_prev.next  # becomes the group's last node
        prev, cur = group_next, first  # reverse onto group_next: already linked to the rest
        while cur is not group_next:
            cur.next, prev, cur = prev, cur, cur.next
        group_prev.next = kth
        group_prev = first


def reverse_kgroup(head: Optional['ListNode'], k: float) -> Optional['ListNode']:
    _check_k(k)
    if k == 1:
        return head
    dummy = ListNode(0, head)
    _reverse_groups_after(dummy, int(k))
    return dummy.next


def reverse_kgroup_from_end(head: Optional['ListNode'], k: int) -> Optional['ListNode']:
    _check_k(k)
    k = int(k)
    if k == 1:
        return head
    n = 0
    p = head
    while p:
        n += 1
        p = p.next
    dummy = ListNode(0, head)
    before = dummy
    for _ in range(n % k):
        before = before.next
    _reverse_groups_after(before, k)
    return dummy.next
