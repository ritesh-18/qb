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

// L1: classic recursion. If p or q is at this node, this node is the answer for its subtree.
// If both sides report something, this node is where the two paths split.
export function lowestCommonAncestor(root: TreeNode | null, p: TreeNode, q: TreeNode): TreeNode {
  const search = (node: TreeNode | null): TreeNode | null => {
    if (node === null || node === p || node === q) return node;
    const l = search(node.left);
    const r = search(node.right);
    if (l && r) return node;
    return l ?? r;
  };
  const found = search(root);
  if (found === null) throw new RangeError('p and q must both be in the tree');
  return found;
}

// L2: binary lifting. up[j][i] is the 2^j-th ancestor of node i (or -1).
// Lift the deeper node to the same depth, then lift both while their ancestors differ.
export class LCAIndex {
  private readonly id = new Map<TreeNode, number>();
  private readonly nodes: TreeNode[] = [];
  private readonly depth: number[] = [];
  private readonly up: Int32Array[] = [];

  constructor(root: TreeNode | null) {
    const parent: number[] = [];
    if (root !== null) {
      // BFS: iterative, so deep trees are fine, and parents get ids before children.
      this.add(root, -1, 0, parent);
      for (let h = 0; h < this.nodes.length; h++) {
        const n = this.nodes[h]!;
        for (const c of [n.left, n.right]) if (c) this.add(c, h, this.depth[h]! + 1, parent);
      }
    }
    const size = this.nodes.length;
    let levels = 1;
    while (1 << levels < size) levels++;
    this.up.push(Int32Array.from(parent));
    for (let j = 1; j < levels; j++) {
      const prev = this.up[j - 1]!;
      const cur = new Int32Array(size);
      for (let i = 0; i < size; i++) {
        const mid = prev[i]!;
        cur[i] = mid === -1 ? -1 : prev[mid]!;
      }
      this.up.push(cur);
    }
  }

  private add(node: TreeNode, parentId: number, d: number, parent: number[]): void {
    this.id.set(node, this.nodes.length);
    this.nodes.push(node);
    this.depth.push(d);
    parent.push(parentId);
  }

  query(p: TreeNode, q: TreeNode): TreeNode | null {
    const pa = this.id.get(p);
    const qb = this.id.get(q);
    if (pa === undefined || qb === undefined) return null;
    let a: number = pa;
    let b: number = qb;
    if (this.depth[a]! < this.depth[b]!) [a, b] = [b, a];
    let diff = this.depth[a]! - this.depth[b]!;
    for (let j = 0; diff > 0; j++, diff >>= 1) if (diff & 1) a = this.up[j]![a]!;
    if (a === b) return this.nodes[a]!;
    for (let j = this.up.length - 1; j >= 0; j--) {
      const ua: number = this.up[j]![a]!;
      const ub: number = this.up[j]![b]!;
      if (ua !== ub) {
        a = ua;
        b = ub;
      }
    }
    return this.nodes[this.up[0]![a]!]!;
  }
}

// L3: count how many target nodes each subtree contains (post-order, iterative).
// The first node, bottom-up, whose subtree contains all of them is the answer.
export function lcaOfNodes(root: TreeNode | null, nodes: readonly TreeNode[]): TreeNode | null {
  const targets = new Set(nodes);
  if (root === null || targets.size === 0) return null;
  const order: TreeNode[] = [];
  const stack: TreeNode[] = [root];
  while (stack.length > 0) {
    const n = stack.pop()!;
    order.push(n);
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  const count = new Map<TreeNode, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i]!;
    const c =
      (targets.has(n) ? 1 : 0) +
      (n.left ? count.get(n.left)! : 0) +
      (n.right ? count.get(n.right)! : 0);
    if (c === targets.size) return n; // children come before parents, so this is the lowest
    count.set(n, c);
  }
  return null; // some target is not in the tree
}
