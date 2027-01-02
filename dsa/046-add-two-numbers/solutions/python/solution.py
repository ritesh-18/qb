# L1: walk both lists together with a carry, building a new list -- O(m + n).
# L2: most-significant first: copy digits into two lists, add from the end, prepend nodes -- O(m + n).
# L3: grade-school multiplication; digit i of a times digit j of b lands in slot i + j -- O(m * n).


def _digits(node: Optional['ListNode']) -> List[int]:
    out = []
    while node:
        out.append(node.val)
        node = node.next
    return out


def add_two_numbers(a: Optional['ListNode'], b: Optional['ListNode']) -> Optional['ListNode']:
    dummy = tail = ListNode()
    carry = 0
    while a or b or carry:
        total = (a.val if a else 0) + (b.val if b else 0) + carry
        carry, digit = divmod(total, 10)
        tail.next = ListNode(digit)
        tail = tail.next
        a = a.next if a else None
        b = b.next if b else None
    return dummy.next


def add_two_numbers_forward(a: Optional['ListNode'], b: Optional['ListNode']) -> Optional['ListNode']:
    da, db = _digits(a), _digits(b)
    head = None
    carry = 0
    while da or db or carry:
        total = (da.pop() if da else 0) + (db.pop() if db else 0) + carry
        carry, digit = divmod(total, 10)
        head = ListNode(digit, head)  # prepend
    return head


def multiply_two_numbers(a: Optional['ListNode'], b: Optional['ListNode']) -> Optional['ListNode']:
    da, db = _digits(a), _digits(b)
    if not da or not db:
        return None
    out = [0] * (len(da) + len(db))
    for i, x in enumerate(da):
        carry = 0
        for j, y in enumerate(db):
            carry, out[i + j] = divmod(out[i + j] + x * y + carry, 10)
        k = i + len(db)
        while carry:
            carry, out[k] = divmod(out[k] + carry, 10)
            k += 1
    while len(out) > 1 and out[-1] == 0:  # least-significant first: leading zeros are at the end
        out.pop()
    dummy = tail = ListNode()
    for d in out:
        tail.next = ListNode(d)
        tail = tail.next
    return dummy.next
