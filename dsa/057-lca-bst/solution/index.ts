// Reference solution for 057. Same exports as src/index.ts.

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

/**
 * L1 + L2. Walk down from the root. While both values are on the same side, go that way.
 * The first node where they split (or that equals one of them) is the answer.
 */
export function lcaBST(root: TreeNode | null, p: number, q: number): TreeNode | null {
  const lo = Math.min(p, q);
  const hi = Math.max(p, q);
  let cur = root;
  while (cur) {
    if (hi < cur.val) cur = cur.left;
    else if (lo > cur.val) cur = cur.right;
    else return cur; // lo <= cur.val <= hi
  }
  return null;
}

/**
 * L3. Record every node's parent with one iterative traversal, then collect p's ancestors
 * and walk up from q until we hit one of them.
 */
export function lcaBinaryTree(root: TreeNode | null, p: number, q: number): TreeNode | null {
  if (!root) return null;
  const parent = new Map<TreeNode, TreeNode | null>([[root, null]]);
  let pNode: TreeNode | null = null;
  let qNode: TreeNode | null = null;
  const stack: TreeNode[] = [root];
  while (stack.length > 0 && (!pNode || !qNode)) {
    const node = stack.pop()!;
    if (node.val === p) pNode = node;
    if (node.val === q) qNode = node;
    for (const child of [node.left, node.right]) {
      if (child) {
        parent.set(child, node);
        stack.push(child);
      }
    }
  }
  if (!pNode || !qNode) return null;
  const ancestors = new Set<TreeNode>();
  for (let cur: TreeNode | null = pNode; cur; cur = parent.get(cur) ?? null) ancestors.add(cur);
  for (let cur: TreeNode | null = qNode; cur; cur = parent.get(cur) ?? null) {
    if (ancestors.has(cur)) return cur;
  }
  return null; // unreachable: the root is an ancestor of both
}
