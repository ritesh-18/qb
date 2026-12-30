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

// L1 + L2: backtracking DFS with an explicit stack and ONE shared path array.
// Each stack entry is a node to enter, or a marker to leave it (pop it off the path).
// The path is copied only when a leaf matches, so the cost is O(n + total output size).
export function pathSum(root: TreeNode | null, target: number): number[][] {
  const result: number[][] = [];
  if (root === null) return result;
  const path: number[] = [];
  let sum = 0;
  const stack: (TreeNode | 'leave')[] = [root];
  while (stack.length > 0) {
    const item = stack.pop()!;
    if (item === 'leave') {
      sum -= path.pop()!;
      continue;
    }
    path.push(item.val);
    sum += item.val;
    stack.push('leave');
    if (item.left === null && item.right === null) {
      if (sum === target) result.push(path.slice());
      continue;
    }
    // Push right first so the left subtree is explored first (left-to-right output order).
    if (item.right) stack.push(item.right);
    if (item.left) stack.push(item.left);
  }
  return result;
}

// L3: prefix sums along the current root-to-node path. A downward path ending here sums to
// target exactly when some earlier prefix equals (current prefix - target).
// `seen` counts prefixes on the current path only, so entries are removed when we leave a node.
export function countPathSums(root: TreeNode | null, target: number): number {
  if (root === null) return 0;
  const seen = new Map<number, number>([[0, 1]]);
  let count = 0;
  const stack: { node: TreeNode; prefix: number; leaving: boolean }[] = [{ node: root, prefix: 0, leaving: false }];
  while (stack.length > 0) {
    const { node, prefix, leaving } = stack.pop()!;
    const here = prefix + node.val;
    if (leaving) {
      const c = seen.get(here)! - 1;
      if (c === 0) seen.delete(here);
      else seen.set(here, c);
      continue;
    }
    count += seen.get(here - target) ?? 0;
    seen.set(here, (seen.get(here) ?? 0) + 1);
    stack.push({ node, prefix, leaving: true });
    if (node.right) stack.push({ node: node.right, prefix: here, leaving: false });
    if (node.left) stack.push({ node: node.left, prefix: here, leaving: false });
  }
  return count;
}
