// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// The tree helpers at the top are finished code: use them, don't change them.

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

/** L1 + L2. Mirrors the tree in place (swap every node's children) and returns the same root. L2: no recursion. */
export function invertTree(root: TreeNode | null): TreeNode | null {
  throw new Error('TODO');
}

/** L3. Returns a NEW mirrored tree. The input must not change. */
export function invertedCopy(root: TreeNode | null): TreeNode | null {
  throw new Error('TODO');
}

/** L3. True if the tree is a mirror image of itself around its centre. */
export function isSymmetric(root: TreeNode | null): boolean {
  throw new Error('TODO');
}
