// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// ---- Your code ----

/** L1: digits stored least-significant first. Returns a NEW list; inputs are not changed. */
export function addTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null {
  throw new Error('TODO');
}

/** L2: digits stored most-significant first. No recursion, inputs not changed. */
export function addTwoNumbersForward(a: ListNode | null, b: ListNode | null): ListNode | null {
  throw new Error('TODO');
}

/** L3: digits least-significant first. Returns the product, no leading zeros. */
export function multiplyTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null {
  throw new Error('TODO');
}
