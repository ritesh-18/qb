// Reference solution for 060. Same exports as src/index.ts.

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

/** L1 + L2. Carry the largest value seen so far on the path down, using an explicit stack. */
export function goodNodes(root: TreeNode | null): number {
  if (!root) return 0;
  let count = 0;
  const stack: [TreeNode, number][] = [[root, root.val]];
  while (stack.length > 0) {
    const [node, maxAbove] = stack.pop()!;
    if (node.val >= maxAbove) count++;
    const nextMax = Math.max(maxAbove, node.val);
    if (node.left) stack.push([node.left, nextMax]);
    if (node.right) stack.push([node.right, nextMax]);
  }
  return count;
}

/** Fenwick (binary indexed) tree over positions 1..n: point add, prefix sum, both O(log n). */
class Fenwick {
  private tree: number[];
  constructor(n: number) {
    this.tree = new Array<number>(n + 1).fill(0);
  }
  add(i: number, delta: number): void {
    for (; i < this.tree.length; i += i & -i) this.tree[i]! += delta;
  }
  prefix(i: number): number {
    let s = 0;
    for (; i > 0; i -= i & -i) s += this.tree[i]!;
    return s;
  }
}

/**
 * L3. Keep the values on the current root-to-node path in a Fenwick tree (indexed by value rank).
 * "Ancestors greater than v" = path size - (path values <= v). Add a value on the way down,
 * remove it on the way back up.
 */
export function goodNodesWithK(root: TreeNode | null, k: number): number {
  if (!Number.isInteger(k) || k < 0) throw new RangeError(`k must be a non-negative integer, got ${k}`);
  if (!root) return 0;

  // Rank every distinct value: rank 1 is the smallest.
  const values: number[] = [];
  const walk: TreeNode[] = [root];
  while (walk.length > 0) {
    const node = walk.pop()!;
    values.push(node.val);
    if (node.left) walk.push(node.left);
    if (node.right) walk.push(node.right);
  }
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const rank = new Map<number, number>();
  sorted.forEach((v, i) => rank.set(v, i + 1));

  const fenwick = new Fenwick(sorted.length);
  let pathSize = 0;
  let count = 0;
  // Each node is pushed twice: once to enter it, and once (exit = true) to leave it after its subtree.
  const stack: [TreeNode, boolean][] = [[root, false]];
  while (stack.length > 0) {
    const [node, exit] = stack.pop()!;
    const r = rank.get(node.val)!;
    if (exit) {
      fenwick.add(r, -1);
      pathSize--;
      continue;
    }
    const greater = pathSize - fenwick.prefix(r);
    if (greater <= k) count++;
    fenwick.add(r, 1);
    pathSize++;
    stack.push([node, true]);
    if (node.right) stack.push([node.right, false]);
    if (node.left) stack.push([node.left, false]);
  }
  return count;
}
