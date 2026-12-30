// Reference solution for 050 · Reverse Nodes in K-Group.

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

function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`k must be an integer >= 1, got ${k}`);
}

/**
 * Reverses every full group of k nodes that follows `before`, in place.
 * `before` is the node just in front of the first group (a dummy for the head).
 */
function reverseGroupsAfter(before: ListNode, k: number): void {
  let groupPrev = before;
  for (;;) {
    // Is there a full group ahead? Find its last node.
    let kth: ListNode | null = groupPrev;
    for (let i = 0; i < k && kth; i++) kth = kth.next;
    if (!kth) return; // fewer than k nodes left: leave them as they are

    const groupNext = kth.next;
    const first = groupPrev.next!; // becomes the group's last node after reversing
    // Standard reversal, but the "null" we reverse onto is groupNext,
    // so the reversed group is already linked to the rest of the list.
    let prev: ListNode | null = groupNext;
    let cur: ListNode | null = first;
    while (cur !== groupNext) {
      const next: ListNode | null = cur!.next;
      cur!.next = prev;
      prev = cur;
      cur = next;
    }
    groupPrev.next = kth; // kth is the new first node of the group
    groupPrev = first;
  }
}

export function reverseKGroup(head: ListNode | null, k: number): ListNode | null {
  checkK(k);
  if (k === 1) return head;
  const dummy = new ListNode(0, head);
  reverseGroupsAfter(dummy, k);
  return dummy.next;
}

// Counting from the tail means the leftover (n % k nodes) sits at the front.
// Skip it, then every remaining group is full: reuse the same routine.
export function reverseKGroupFromEnd(head: ListNode | null, k: number): ListNode | null {
  checkK(k);
  if (k === 1) return head;
  let n = 0;
  for (let p = head; p; p = p.next) n++;
  const dummy = new ListNode(0, head);
  let before = dummy;
  for (let i = 0; i < n % k; i++) before = before.next!;
  reverseGroupsAfter(before, k);
  return dummy.next;
}
