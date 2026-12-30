// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// ---- Given: tree helpers for L3. These are finished; don't change them. ----
export class TreeNode {
  constructor(
    public val: number,
    public left: TreeNode | null = null,
    public right: TreeNode | null = null,
  ) {}
}

/** Builds a tree from LeetCode-style level order: `null` marks a missing child. */
export function fromArray(values: (number | null)[]): TreeNode | null {
  if (values.length === 0 || values[0] == null) return null;
  const root = new TreeNode(values[0]);
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;
  while (head < queue.length && i < values.length) {
    const node = queue[head++]!;
    const l = values[i++];
    if (l != null) queue.push((node.left = new TreeNode(l)));
    if (i < values.length) {
      const r = values[i++];
      if (r != null) queue.push((node.right = new TreeNode(r)));
    }
  }
  return root;
}

/** The reverse of fromArray, with trailing nulls removed. */
export function toArray(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++]!;
    out.push(node ? node.val : null);
    if (node) queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}
// ---- end of given code ----

// L1 (and L2: O(n) time, O(1) extra space)
export function robCircle(nums: number[]): number {
  throw new Error('TODO');
}

// L3
export function robTree(root: TreeNode | null): number {
  throw new Error('TODO');
}
