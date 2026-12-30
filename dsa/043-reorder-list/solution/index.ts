// Reference solution for 043 · Reorder List.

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

function reverse(head: ListNode | null): ListNode | null {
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

export function reorderList(head: ListNode | null): void {
  if (!head || !head.next) return;
  // 1. Middle: slow stops at the end of the first half (the first half gets the extra node).
  let slow: ListNode = head;
  let fast: ListNode = head;
  while (fast.next && fast.next.next) {
    slow = slow.next!;
    fast = fast.next.next;
  }
  // 2. Cut and reverse the second half.
  let second = reverse(slow.next);
  slow.next = null;
  // 3. Weave: first-half node, then second-half node, alternating.
  let first: ListNode | null = head;
  while (second) {
    const firstNext: ListNode | null = first!.next;
    const secondNext: ListNode | null = second.next;
    first!.next = second;
    second.next = firstNext;
    first = firstNext;
    second = secondNext;
  }
}

export function unreorderList(head: ListNode | null): void {
  if (!head || !head.next) return;
  // Nodes at even positions (0, 2, 4, ...) are the first half in order.
  // Nodes at odd positions (1, 3, 5, ...) are the second half, reversed.
  const oddHead: ListNode = head.next;
  let even: ListNode = head;
  let odd: ListNode = oddHead;
  while (odd.next) {
    even.next = odd.next;
    even = odd.next;
    odd.next = even.next;
    if (!odd.next) break;
    odd = odd.next;
  }
  odd.next = null;
  even.next = reverse(oddHead);
}
