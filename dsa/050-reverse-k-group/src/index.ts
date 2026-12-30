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

/**
 * L1 + L2: reverse the nodes in each consecutive group of k, counting from the head.
 * A final group shorter than k keeps its order. k must be an integer >= 1 (else RangeError).
 * L2: relink nodes (don't swap values), O(1) extra space, no recursion.
 */
export function reverseKGroup(head: ListNode | null, k: number): ListNode | null {
  throw new Error('TODO');
}

/** L3: same, but groups are counted from the TAIL, so the short group is at the front. */
export function reverseKGroupFromEnd(head: ListNode | null, k: number): ListNode | null {
  throw new Error('TODO');
}
