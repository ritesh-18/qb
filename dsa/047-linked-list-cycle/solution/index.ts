// Reference solution for 047 · Linked List Cycle.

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

// L1: Floyd's tortoise and hare. In a cycle the hare gains one step per round, so it must land on the tortoise.
export function hasCycle(head: ListNode | null): boolean {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}

// L2: after the meeting point, a pointer from head and a pointer from the meeting
// point, both moving one step, meet exactly at the cycle start.
export function detectCycle(head: ListNode | null): ListNode | null {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) {
      let a = head;
      let b = slow;
      while (a !== b) {
        a = a!.next;
        b = b!.next;
      }
      return a;
    }
  }
  return null;
}

// L3: the same algorithm on an implicit list where next(x) = f(x).
export function findCycle(f: (x: number) => number, x0: number): { mu: number; lambda: number } {
  // Phase 1: find a meeting point inside the cycle.
  let tortoise = f(x0);
  let hare = f(f(x0));
  while (tortoise !== hare) {
    tortoise = f(tortoise);
    hare = f(f(hare));
  }
  // Phase 2: mu = steps from x0 to the cycle start.
  let mu = 0;
  tortoise = x0;
  while (tortoise !== hare) {
    tortoise = f(tortoise);
    hare = f(hare);
    mu++;
  }
  // Phase 3: walk once around the cycle to measure it.
  let lambda = 1;
  hare = f(tortoise);
  while (tortoise !== hare) {
    hare = f(hare);
    lambda++;
  }
  return { mu, lambda };
}
