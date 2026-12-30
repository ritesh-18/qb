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

// L1 + L2: an in-order walk of a BST visits values in strictly increasing order.
// Iterative with an explicit stack, so a 100k-deep tree can't overflow the call stack.
export function isValidBST(root: TreeNode | null): boolean {
  const stack: TreeNode[] = [];
  let node = root;
  let hasPrev = false;
  let prev = 0;
  while (node !== null || stack.length > 0) {
    while (node !== null) {
      stack.push(node);
      node = node.left;
    }
    const top = stack.pop()!;
    if (hasPrev && top.val <= prev) return false;
    hasPrev = true;
    prev = top.val;
    node = top.right;
  }
  return true;
}

interface Info {
  isBST: boolean;
  size: number;
  min: number;
  max: number;
}

// L3: post-order. Each subtree reports whether it is a BST, its size and its value range,
// so the parent decides in O(1). One pass, O(n).
export function largestBSTSubtree(root: TreeNode | null): number {
  let best = 0;
  const visit = (node: TreeNode | null): Info => {
    if (node === null) return { isBST: true, size: 0, min: Infinity, max: -Infinity };
    const l = visit(node.left);
    const r = visit(node.right);
    if (l.isBST && r.isBST && l.max < node.val && node.val < r.min) {
      const size = l.size + r.size + 1;
      best = Math.max(best, size);
      return { isBST: true, size, min: Math.min(l.min, node.val), max: Math.max(r.max, node.val) };
    }
    return { isBST: false, size: 0, min: 0, max: 0 };
  };
  visit(root);
  return best;
}
