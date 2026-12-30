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

/**
 * Builds a list and links the tail back to the node at index `pos`.
 * pos = -1 means no cycle. Throws RangeError if pos is out of range.
 */
export function fromArrayWithCycle(values: number[], pos: number): ListNode | null {
  if (pos !== -1 && (!Number.isInteger(pos) || pos < 0 || pos >= values.length)) {
    throw new RangeError(`pos ${pos} out of range`);
  }
  const head = fromArray(values);
  if (pos === -1 || !head) return head;
  let target: ListNode | null = null;
  let tail = head;
  for (let i = 0, n: ListNode | null = head; n; i++, n = n.next) {
    if (i === pos) target = n;
    tail = n;
  }
  tail.next = target;
  return head;
}

// ---- Your code ----

/** L1: true if following `next` from head ever revisits a node. */
export function hasCycle(head: ListNode | null): boolean {
  throw new Error('TODO');
}

/** L2: the first node of the cycle, or null. O(1) extra space, list not modified. */
export function detectCycle(head: ListNode | null): ListNode | null {
  throw new Error('TODO');
}

/** L3: for the sequence x0, f(x0), f(f(x0)), ... return the tail length mu and cycle length lambda. */
export function findCycle(f: (x: number) => number, x0: number): { mu: number; lambda: number } {
  throw new Error('TODO');
}
