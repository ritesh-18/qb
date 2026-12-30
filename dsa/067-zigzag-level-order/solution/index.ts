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

/** Given. A node of an N-ary tree (used in L3). */
export class NaryNode {
  val: number;
  children: NaryNode[];
  constructor(val: number, children: NaryNode[] = []) {
    this.val = val;
    this.children = children;
  }
}

// One BFS for both versions: process the tree level by level, always enqueueing children
// left to right, and fill each level's array from the front or the back by index.
// Writing by index avoids unshift (O(width) per call) and a separate reverse.
function zigzag<T extends { val: number }>(root: T | null, childrenOf: (n: T) => Iterable<T | null>): number[][] {
  const result: number[][] = [];
  if (root === null) return result;
  let level: T[] = [root];
  let leftToRight = true;
  while (level.length > 0) {
    const width = level.length;
    const values = new Array<number>(width);
    const next: T[] = [];
    for (let i = 0; i < width; i++) {
      const node = level[i]!;
      values[leftToRight ? i : width - 1 - i] = node.val;
      for (const c of childrenOf(node)) if (c !== null) next.push(c);
    }
    result.push(values);
    level = next;
    leftToRight = !leftToRight;
  }
  return result;
}

export function zigzagLevelOrder(root: TreeNode | null): number[][] {
  return zigzag(root, (n) => [n.left, n.right]);
}

export function zigzagNary(root: NaryNode | null): number[][] {
  return zigzag(root, (n) => n.children);
}
