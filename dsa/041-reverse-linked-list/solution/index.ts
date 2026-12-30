// Reference solution for 041 · Reverse Linked List.

// ---- Given: linked-list helpers (finished code, shared with the tests) ----

export class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val = 0, next: ListNode | null = null) {
    this.val = val;
    this.next = next;
  }
}

/** Builds a list from an array. Returns null for []. */
export function fromArray(values: number[]): ListNode | null {
  const dummy = new ListNode();
  let tail = dummy;
  for (const v of values) {
    tail.next = new ListNode(v);
    tail = tail.next;
  }
  return dummy.next;
}

/** Converts a list back to an array. Throws if the list has more than 10,000,000 nodes (or a cycle). */
export function toArray(head: ListNode | null): number[] {
  const out: number[] = [];
  for (let n = head; n; n = n.next) {
    if (out.length >= 10_000_000) throw new Error('toArray: list too long or has a cycle');
    out.push(n.val);
  }
  return out;
}

// ---- Solution ----

/** Iterative reversal: walk the list once, pointing each node back at its predecessor. */
export function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let cur = head;
  while (cur) {
    const next: ListNode | null = cur.next;
    cur.next = prev;
    prev = cur;
    cur = next;
  }
  return prev;
}

export function reverseBetween(head: ListNode | null, left: number, right: number): ListNode | null {
  if (!Number.isInteger(left) || !Number.isInteger(right) || left < 1 || right < left) {
    throw new RangeError(`invalid range ${left}..${right}`);
  }
  const dummy = new ListNode(0, head);
  let before: ListNode = dummy;
  for (let i = 1; i < left; i++) {
    if (!before.next) return head; // left is past the end: nothing to reverse
    before = before.next;
  }
  const first = before.next;
  if (!first) return head;
  // "Head insertion": repeatedly move the node after `first` to the front of the segment.
  for (let i = left; i < right && first.next; i++) {
    const moved: ListNode = first.next;
    first.next = moved.next;
    moved.next = before.next;
    before.next = moved;
  }
  return dummy.next;
}

export function isPalindrome(head: ListNode | null): boolean {
  if (!head || !head.next) return true;
  // 1. Find the end of the first half (slow stops at the middle, or the left middle).
  let slow: ListNode = head;
  let fast: ListNode = head;
  while (fast.next && fast.next.next) {
    slow = slow.next!;
    fast = fast.next.next;
  }
  // 2. Reverse the second half, compare, then reverse it back so the caller's list is unchanged.
  const secondHead = reverseList(slow.next);
  let a: ListNode | null = head;
  let b = secondHead;
  let ok = true;
  while (b) {
    if (a!.val !== b.val) { ok = false; break; }
    a = a!.next;
    b = b.next;
  }
  slow.next = reverseList(secondHead);
  return ok;
}
