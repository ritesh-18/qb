// Reference solution. Same exports as src/index.ts.

// ── Given: tree helpers (finished code, shared by the tests and your solution) ──

/** Given. A binary tree node. */
export class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val = 0, left: TreeNode | null = null, right: TreeNode | null = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

/** Given. Builds a tree from level-order values; `null` means "no node here" (LeetCode style). */
export function fromArray(values: readonly (number | null)[]): TreeNode | null {
  const first = values[0];
  if (first === undefined || first === null) return null;
  const root = new TreeNode(first);
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;
  while (i < values.length && head < queue.length) {
    const node = queue[head++]!;
    const l = values[i++];
    if (l !== undefined && l !== null) {
      node.left = new TreeNode(l);
      queue.push(node.left);
    }
    const r = values[i++];
    if (r !== undefined && r !== null) {
      node.right = new TreeNode(r);
      queue.push(node.right);
    }
  }
  return root;
}

/** Given. Level-order values with `null` for gaps, trailing nulls removed. Inverse of `fromArray`. */
export function toArray(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let h = 0; h < queue.length; h++) {
    const node = queue[h] ?? null;
    if (node === null) {
      out.push(null);
      continue;
    }
    out.push(node.val);
    queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

// L1 + L2: iterative in-order walk that stops at the k-th visit. O(h + k).
export function kthSmallest(root: TreeNode | null, k: number): number {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`k must be a positive integer, got ${k}`);
  const stack: TreeNode[] = [];
  let node = root;
  let remaining = k;
  while (node !== null || stack.length > 0) {
    while (node !== null) {
      stack.push(node);
      node = node.left;
    }
    const top = stack.pop()!;
    if (--remaining === 0) return top.val;
    node = top.right;
  }
  throw new RangeError(`k = ${k} is larger than the number of nodes`);
}

class OSNode {
  left: OSNode | null = null;
  right: OSNode | null = null;
  size = 1; // nodes in this subtree, including this one
  constructor(public val: number) {}
}

const sizeOf = (n: OSNode | null): number => (n === null ? 0 : n.size);

// L3: every node stores the size of its subtree, so we can steer straight to the k-th value in O(h).
export class OrderStatisticTree {
  private root: OSNode | null = null;

  constructor(values?: Iterable<number>) {
    if (values) for (const v of values) this.insert(v);
  }

  get size(): number {
    return sizeOf(this.root);
  }

  private has(val: number): boolean {
    let n = this.root;
    while (n !== null) {
      if (val === n.val) return true;
      n = val < n.val ? n.left : n.right;
    }
    return false;
  }

  insert(val: number): boolean {
    if (this.has(val)) return false; // check first, so sizes are only bumped on a real insert
    const node = new OSNode(val);
    if (this.root === null) {
      this.root = node;
      return true;
    }
    let n = this.root;
    for (;;) {
      n.size++;
      if (val < n.val) {
        if (n.left === null) { n.left = node; return true; }
        n = n.left;
      } else {
        if (n.right === null) { n.right = node; return true; }
        n = n.right;
      }
    }
  }

  delete(val: number): boolean {
    if (!this.has(val)) return false;
    this.root = this.remove(this.root!, val);
    return true;
  }

  // `val` is known to be in this subtree.
  private remove(n: OSNode, val: number): OSNode | null {
    n.size--;
    if (val < n.val) n.left = this.remove(n.left!, val);
    else if (val > n.val) n.right = this.remove(n.right!, val);
    else {
      if (n.left === null) return n.right;
      if (n.right === null) return n.left;
      let succ = n.right; // two children: copy the in-order successor here, then delete it on the right
      while (succ.left !== null) succ = succ.left;
      n.val = succ.val;
      n.right = this.remove(n.right, succ.val);
    }
    return n;
  }

  kthSmallest(k: number): number {
    if (!Number.isInteger(k) || k < 1 || k > this.size) throw new RangeError(`k out of range: ${k}`);
    let n = this.root;
    let rest = k;
    while (n !== null) {
      const leftSize = sizeOf(n.left);
      if (rest <= leftSize) n = n.left;
      else if (rest === leftSize + 1) return n.val;
      else {
        rest -= leftSize + 1;
        n = n.right;
      }
    }
    throw new Error('unreachable: sizes are inconsistent');
  }
}
