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

const NULL = '#';

// L1 + L2: level order with "#" for missing children, trailing "#" trimmed.
// Iterative in both directions, so depth doesn't matter. Tokens are pushed into an array
// and joined once at the end, so building the string is O(n).
export function serialize(root: TreeNode | null): string {
  const out: string[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let h = 0; h < queue.length; h++) {
    const node = queue[h] ?? null;
    if (node === null) {
      out.push(NULL);
      continue;
    }
    out.push(String(node.val));
    queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === NULL) out.pop();
  return out.join(',');
}

export function deserialize(data: string): TreeNode | null {
  if (data === '') return null;
  const tokens = data.split(',');
  const make = (t: string | undefined): TreeNode | null =>
    t === undefined || t === NULL ? null : new TreeNode(Number(t));
  const root = make(tokens[0]);
  if (root === null) return null;
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;
  // Use a read pointer instead of queue.shift(), which can be O(n) per call.
  while (i < tokens.length && head < queue.length) {
    const node = queue[head++]!;
    node.left = make(tokens[i++]);
    if (node.left) queue.push(node.left);
    node.right = make(tokens[i++]);
    if (node.right) queue.push(node.right);
  }
  return root;
}

// L3: preorder of a BST is enough on its own, because the BST ordering tells us where each
// value goes. Iterative preorder so deep trees are fine.
export function serializeBST(root: TreeNode | null): string {
  const out: number[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const n = stack.pop()!;
    out.push(n.val);
    if (n.right) stack.push(n.right);
    if (n.left) stack.push(n.left);
  }
  return out.join(',');
}

// O(n) rebuild. The stack holds the path of nodes that may still get a right child.
// A smaller value is the left child of the stack top. A larger value belongs as the right
// child of the last (deepest-popped) ancestor that is smaller than it.
export function deserializeBST(data: string): TreeNode | null {
  if (data === '') return null;
  const vals = data.split(',').map(Number);
  const root = new TreeNode(vals[0]!);
  const stack: TreeNode[] = [root];
  for (let i = 1; i < vals.length; i++) {
    const node = new TreeNode(vals[i]!);
    let parent = stack[stack.length - 1]!;
    if (node.val < parent.val) {
      parent.left = node;
    } else {
      while (stack.length > 0 && stack[stack.length - 1]!.val < node.val) parent = stack.pop()!;
      parent.right = node;
    }
    stack.push(node);
  }
  return root;
}
