// Reference solution for 051. Same exports as src/index.ts.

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

/** L1 + L2. Visit every node once with an explicit stack and swap its children. */
export function invertTree(root: TreeNode | null): TreeNode | null {
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    const tmp = node.left;
    node.left = node.right;
    node.right = tmp;
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  return root;
}

/** L3. Walk the original and build the copy side by side: the copy's left comes from the original's right. */
export function invertedCopy(root: TreeNode | null): TreeNode | null {
  if (!root) return null;
  const copyRoot = new TreeNode(root.val);
  const stack: [TreeNode, TreeNode][] = [[root, copyRoot]];
  while (stack.length > 0) {
    const [orig, copy] = stack.pop()!;
    if (orig.right) {
      copy.left = new TreeNode(orig.right.val);
      stack.push([orig.right, copy.left]);
    }
    if (orig.left) {
      copy.right = new TreeNode(orig.left.val);
      stack.push([orig.left, copy.right]);
    }
  }
  return copyRoot;
}

/** L3. Compare the left subtree with the right subtree, pairing outer with outer and inner with inner. */
export function isSymmetric(root: TreeNode | null): boolean {
  if (!root) return true;
  const stack: [TreeNode | null, TreeNode | null][] = [[root.left, root.right]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    if (a === null && b === null) continue;
    if (a === null || b === null || a.val !== b.val) return false;
    stack.push([a.left, b.right], [a.right, b.left]);
  }
  return true;
}
