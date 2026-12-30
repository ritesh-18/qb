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
 * L1: remove the n-th node from the end (n = 1 is the last node) and return the new head.
 * n must be an integer with 1 <= n <= length, else RangeError (and the list is left unchanged).
 */
export function removeNthFromEnd(head: ListNode | null, n: number): ListNode | null {
  throw new Error('TODO');
}

/**
 * L2: return the k-th item from the end of a sequence you can read only once.
 * One pass, O(k) memory. RangeError if k is not an integer >= 1 or the sequence has fewer than k items.
 */
export function kthFromEnd<T>(source: Iterable<T>, k: number): T {
  throw new Error('TODO');
}

/**
 * L3: swap the k-th node from the start with the k-th node from the end by relinking nodes
 * (not by swapping values). Returns the new head. RangeError unless 1 <= k <= length (integer).
 */
export function swapNodes(head: ListNode | null, k: number): ListNode | null {
  throw new Error('TODO');
}
