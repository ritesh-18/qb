// Reference solution for 046 · Add Two Numbers.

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

// L1: walk both lists together, carrying into the next digit.
export function addTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null {
  const dummy = new ListNode();
  let tail = dummy;
  let carry = 0;
  while (a || b || carry) {
    const sum = (a ? a.val : 0) + (b ? b.val : 0) + carry;
    carry = sum >= 10 ? 1 : 0;
    tail.next = new ListNode(sum % 10);
    tail = tail.next;
    a = a ? a.next : null;
    b = b ? b.next : null;
  }
  return dummy.next;
}

// L2: most-significant digit first. We can't walk backwards, so copy the digits
// into two arrays (stacks), add from the end, and build the answer by PREPENDING.
export function addTwoNumbersForward(a: ListNode | null, b: ListNode | null): ListNode | null {
  const da: number[] = [];
  const db: number[] = [];
  for (let n = a; n; n = n.next) da.push(n.val);
  for (let n = b; n; n = n.next) db.push(n.val);
  let i = da.length - 1;
  let j = db.length - 1;
  let carry = 0;
  let head: ListNode | null = null;
  while (i >= 0 || j >= 0 || carry) {
    const sum = (i >= 0 ? da[i--]! : 0) + (j >= 0 ? db[j--]! : 0) + carry;
    carry = sum >= 10 ? 1 : 0;
    head = new ListNode(sum % 10, head); // prepend
  }
  return head;
}

// L3: grade-school multiplication. Digit i of a times digit j of b lands in slot i + j.
export function multiplyTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null {
  const da: number[] = [];
  const db: number[] = [];
  for (let n = a; n; n = n.next) da.push(n.val);
  for (let n = b; n; n = n.next) db.push(n.val);
  if (da.length === 0 || db.length === 0) return null;
  const out = new Array<number>(da.length + db.length).fill(0);
  for (let i = 0; i < da.length; i++) {
    let carry = 0;
    for (let j = 0; j < db.length; j++) {
      const cur = out[i + j]! + da[i]! * db[j]! + carry;
      out[i + j] = cur % 10;
      carry = Math.floor(cur / 10);
    }
    let k = i + db.length;
    while (carry) {
      const cur = out[k]! + carry;
      out[k] = cur % 10;
      carry = Math.floor(cur / 10);
      k++;
    }
  }
  // Least-significant first, so leading zeros are at the END of the array. Keep at least one digit.
  let len = out.length;
  while (len > 1 && out[len - 1] === 0) len--;
  return fromArray(out.slice(0, len));
}
