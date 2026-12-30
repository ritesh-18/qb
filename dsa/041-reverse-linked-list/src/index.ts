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

/** L1 + L2: reverse the whole list and return the new head. L2: iterative, O(1) extra space. */
export function reverseList(head: ListNode | null): ListNode | null {
  throw new Error('TODO');
}

/**
 * L2: reverse only positions left..right (1-indexed, inclusive) in one pass.
 * left must be an integer >= 1 and right an integer >= left, else RangeError.
 * If right is past the end, reverse up to the last node.
 */
export function reverseBetween(head: ListNode | null, left: number, right: number): ListNode | null {
  throw new Error('TODO');
}

/** L3: is the list a palindrome? O(n) time, O(1) extra space, and the list must be unchanged afterwards. */
export function isPalindrome(head: ListNode | null): boolean {
  throw new Error('TODO');
}
