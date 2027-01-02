# L1: two pointers n apart behind a dummy head; check n fits before changing anything -- one pass.
# L2: ring buffer (deque with maxlen k) of the last k items -- one pass, O(k) memory.
# L3: count the length, find the nodes before positions k and len - k + 1, relink (with a
#     special case for adjacent nodes) -- O(n).


def _check_positive_int(k, name: str) -> None:
    if not float(k).is_integer() or k < 1:
        raise ValueError(f"{name} must be an integer >= 1, got {k}")


def remove_nth_from_end(head: Optional['ListNode'], n: float) -> Optional['ListNode']:
    _check_positive_int(n, "n")
    dummy = ListNode(0, head)
    fast = dummy
    for _ in range(int(n)):
        if not fast.next:
            raise ValueError(f"n = {n} is larger than the list")
        fast = fast.next
    slow = dummy
    while fast.next:  # when fast is the last node, slow is just before the one to remove
        fast = fast.next
        slow = slow.next
    slow.next = slow.next.next
    return dummy.next


def kth_from_end(source: Iterable[Any], k: float) -> Any:
    _check_positive_int(k, "k")
    k = int(k)
    last = deque(maxlen=k)
    for item in source:
        last.append(item)
    if len(last) < k:
        raise ValueError(f"k = {k} but the sequence has only {len(last)} items")
    return last[0]  # the oldest of the last k items


def swap_nodes(head: Optional['ListNode'], k: int) -> Optional['ListNode']:
    _check_positive_int(k, "k")
    length = 0
    p = head
    while p:
        length += 1
        p = p.next
    if k > length:
        raise ValueError(f"k = {k} is larger than the list ({length})")
    i, j = sorted((int(k), length - int(k) + 1))  # 1-indexed positions
    if i == j:
        return head

    dummy = ListNode(0, head)
    prev_x = dummy
    for _ in range(i - 1):
        prev_x = prev_x.next
    prev_y = prev_x
    for _ in range(j - i):
        prev_y = prev_y.next
    x, y = prev_x.next, prev_y.next

    if x.next is y:  # adjacent: prev_x -> x -> y -> rest  becomes  prev_x -> y -> x -> rest
        x.next = y.next
        y.next = x
        prev_x.next = y
    else:
        after_x = x.next
        x.next = y.next
        y.next = after_x
        prev_x.next = y
        prev_y.next = x
    return dummy.next
