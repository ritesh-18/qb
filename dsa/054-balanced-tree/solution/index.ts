// Reference solution for 054. Same exports as src/index.ts.

// ── Given: tree helpers (finished code; the tests use them too) ──────────────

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

/**
 * Builds a tree from LeetCode-style level order, where `null` marks a missing child:
 * fromArray([1, 2, 3, null, 4]) is 1 with children 2 and 3, and 4 is the right child of 2.
 * Iterative, so very deep trees are fine.
 */
export function fromArray(values: ReadonlyArray<number | null>): TreeNode | null {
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

/** The reverse of fromArray: level order with `null` for gaps, trailing nulls removed. Iterative. */
export function toArray(root: TreeNode | null): (number | null)[] {
  if (!root) return [];
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]!;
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

// ── Your code ────────────────────────────────────────────────────────────────

/** L1 + L2. Heights bottom-up in a children-first order; stop at the first node that is out of balance. */
export function isBalanced(root: TreeNode | null): boolean {
  // Reversed pre-order puts every child before its parent.
  const order: TreeNode[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  const height = new Map<TreeNode, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i]!;
    const l = node.left ? height.get(node.left)! : 0;
    const r = node.right ? height.get(node.right)! : 0;
    if (Math.abs(l - r) > 1) return false;
    height.set(node, 1 + Math.max(l, r));
  }
  return true;
}

/** L3. In-order gives the values sorted; building from the middle out gives minimal height. */
export function balanceBST(root: TreeNode | null): TreeNode | null {
  const sorted: number[] = [];
  const stack: TreeNode[] = [];
  let cur = root;
  while (cur || stack.length > 0) {
    while (cur) {
      stack.push(cur);
      cur = cur.left;
    }
    const node = stack.pop()!;
    sorted.push(node.val);
    cur = node.right;
  }
  // Recursion depth here is only log2(n), so it's safe even for 100,000 values.
  const build = (lo: number, hi: number): TreeNode | null => {
    if (lo > hi) return null;
    const mid = (lo + hi) >>> 1;
    return new TreeNode(sorted[mid]!, build(lo, mid - 1), build(mid + 1, hi));
  };
  return build(0, sorted.length - 1);
}
