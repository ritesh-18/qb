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

// L1 + L2: O(n) time, O(1) extra space, no recursion.
// For each node with a left subtree: the rightmost node of that left subtree is the last
// node visited before cur.right in preorder. Hang cur.right there, move the left subtree to
// the right, and continue. Each edge is walked a constant number of times overall.
export function flatten(root: TreeNode | null): void {
  let cur = root;
  while (cur !== null) {
    if (cur.left !== null) {
      let pre = cur.left;
      while (pre.right !== null) pre = pre.right;
      pre.right = cur.right;
      cur.right = cur.left;
      cur.left = null;
    }
    cur = cur.right;
  }
}

// L3: iterative in-order walk, linking each node to the previous one as we go,
// then closing the circle between the last and the first.
export function treeToDoublyList(root: TreeNode | null): TreeNode | null {
  if (root === null) return null;
  const stack: TreeNode[] = [];
  let node: TreeNode | null = root;
  let first: TreeNode | null = null;
  let prev: TreeNode | null = null;
  while (node !== null || stack.length > 0) {
    while (node !== null) {
      stack.push(node);
      node = node.left;
    }
    const cur = stack.pop()!;
    node = cur.right; // read before we overwrite cur.right below
    if (prev === null) first = cur;
    else {
      prev.right = cur;
      cur.left = prev;
    }
    prev = cur;
  }
  // Safe: first and prev are set because the tree is not empty.
  first!.left = prev;
  prev!.right = first;
  return first;
}
