// Reference solution for 044 · Remove Nth Node From End.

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

function checkPositiveInt(k: number, name: string): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`${name} must be an integer >= 1, got ${k}`);
}

export function removeNthFromEnd(head: ListNode | null, n: number): ListNode | null {
  checkPositiveInt(n, 'n');
  const dummy = new ListNode(0, head);
  // Move `fast` n nodes ahead. If the list runs out first, n is too large: throw before changing anything.
  let fast: ListNode = dummy;
  for (let i = 0; i < n; i++) {
    if (!fast.next) throw new RangeError(`n = ${n} is larger than the list`);
    fast = fast.next;
  }
  // Move both until `fast` is the last node. Then `slow` is just before the node to remove.
  let slow: ListNode = dummy;
  while (fast.next) {
    fast = fast.next;
    slow = slow.next!;
  }
  slow.next = slow.next!.next;
  return dummy.next;
}

export function kthFromEnd<T>(source: Iterable<T>, k: number): T {
  checkPositiveInt(k, 'k');
  // Ring buffer holding the last k items seen.
  const ring: T[] = new Array(k);
  let count = 0;
  for (const item of source) {
    ring[count % k] = item;
    count++;
  }
  if (count < k) throw new RangeError(`k = ${k} but the sequence has only ${count} items`);
  // The oldest item in the ring is exactly k from the end.
  return ring[count % k] as T;
}

export function swapNodes(head: ListNode | null, k: number): ListNode | null {
  checkPositiveInt(k, 'k');
  let length = 0;
  for (let p = head; p; p = p.next) length++;
  if (k > length) throw new RangeError(`k = ${k} is larger than the list (${length})`);
  let i = k; // 1-indexed positions of the two nodes
  let j = length - k + 1;
  if (i === j) return head;
  if (i > j) [i, j] = [j, i];

  const dummy = new ListNode(0, head);
  let prevX: ListNode = dummy;
  for (let p = 1; p < i; p++) prevX = prevX.next!;
  let prevY: ListNode = prevX;
  for (let p = i; p < j; p++) prevY = prevY.next!;
  const x = prevX.next!;
  const y = prevY.next!;

  if (x.next === y) {
    // Adjacent: prevX → x → y → rest  becomes  prevX → y → x → rest
    x.next = y.next;
    y.next = x;
    prevX.next = y;
  } else {
    const afterX = x.next;
    x.next = y.next;
    y.next = afterX;
    prevX.next = y;
    prevY.next = x;
  }
  return dummy.next;
}
