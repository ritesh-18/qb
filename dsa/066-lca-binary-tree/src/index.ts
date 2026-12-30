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

/** L1. Lowest common ancestor of nodes p and q (compared by reference). Both are guaranteed to be in the tree. */
export function lowestCommonAncestor(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode {
  throw new Error('TODO');
}

/** L2. Preprocess once, then answer many LCA queries in O(log n) each. */
export class LCAIndex {
  constructor(root: TreeNode | null) {
    throw new Error('TODO');
  }

  /** The LCA of p and q, or null if either node is not in the tree. */
  query(p: TreeNode, q: TreeNode): TreeNode | null {
    throw new Error('TODO');
  }
}

/** L3. LCA of every node in `nodes`. Null if the list is empty or any node is not in the tree. */
export function lcaOfNodes(root: TreeNode | null, nodes: readonly TreeNode[]): TreeNode | null {
  throw new Error('TODO');
}
