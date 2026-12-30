// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// ── Your code ──

/** L1 + L2. The k-th smallest value (1-indexed). RangeError if k is not an integer in [1, n]. L2: O(h + k), no recursion. */
export function kthSmallest(root: TreeNode | null, k: number): number {
  throw new Error('TODO');
}

/** L3. A BST that supports inserts, deletes and fast k-th smallest queries. */
export class OrderStatisticTree {
  constructor(values?: Iterable<number>) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  /** Adds `val`. Returns false (and changes nothing) if it is already present. */
  insert(val: number): boolean {
    throw new Error('TODO');
  }

  /** Removes `val`. Returns false if it was not present. */
  delete(val: number): boolean {
    throw new Error('TODO');
  }

  /** The k-th smallest value (1-indexed). RangeError if k is not an integer in [1, size]. */
  kthSmallest(k: number): number {
    throw new Error('TODO');
  }
}
