# L1: Floyd's tortoise and hare -- O(n) time, O(1) space.
# L2: after they meet, pointers from head and from the meeting point meet at the cycle start.
# L3: the same three phases on the implicit list x -> f(x): meet, find mu, measure lambda.


def has_cycle(head: Optional['ListNode']) -> bool:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            return True
    return False


def detect_cycle(head: Optional['ListNode']) -> Optional['ListNode']:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            a = head
            while a is not slow:
                a = a.next
                slow = slow.next
            return a
    return None


def find_cycle(f: Callable[[int], int], x0: int) -> dict:
    tortoise, hare = f(x0), f(f(x0))
    while tortoise != hare:  # phase 1: meet inside the cycle
        tortoise = f(tortoise)
        hare = f(f(hare))
    mu, tortoise = 0, x0
    while tortoise != hare:  # phase 2: steps from x0 to the cycle start
        tortoise = f(tortoise)
        hare = f(hare)
        mu += 1
    lam, hare = 1, f(tortoise)
    while tortoise != hare:  # phase 3: once around the cycle
        hare = f(hare)
        lam += 1
    return {"mu": mu, "lambda": lam}
