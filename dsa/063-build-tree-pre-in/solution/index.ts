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

function checkLengths(a: readonly number[], b: readonly number[]): void {
  if (a.length !== b.length) {
    throw new RangeError(`traversals have different lengths: ${a.length} and ${b.length}`);
  }
}

// L1 + L2: iterative, O(n).
// Preorder gives nodes in creation order. The stack holds the current path of nodes whose
// right child we haven't placed yet. While the stack top is not the next inorder value, the
// next preorder value must be its left child. When it is, we pop the nodes whose left side is
// finished; the next preorder value is the right child of the last one popped.
export function buildTree(preorder: readonly number[], inorder: readonly number[]): TreeNode | null {
  checkLengths(preorder, inorder);
  if (preorder.length === 0) return null;
  const root = new TreeNode(preorder[0]!);
  const stack: TreeNode[] = [root];
  let inIdx = 0;
  for (let i = 1; i < preorder.length; i++) {
    const child = new TreeNode(preorder[i]!);
    let parent = stack[stack.length - 1]!;
    if (parent.val !== inorder[inIdx]) {
      parent.left = child;
    } else {
      while (stack.length > 0 && stack[stack.length - 1]!.val === inorder[inIdx]) {
        parent = stack.pop()!;
        inIdx++;
      }
      parent.right = child;
    }
    stack.push(child);
  }
  return root;
}

// L3: the mirror image. Postorder read backwards is root, right, left, and inorder read
// backwards is right, root, left. So run the same algorithm from the end, swapping left and right.
export function buildTreeFromPostIn(postorder: readonly number[], inorder: readonly number[]): TreeNode | null {
  checkLengths(postorder, inorder);
  const n = postorder.length;
  if (n === 0) return null;
  const root = new TreeNode(postorder[n - 1]!);
  const stack: TreeNode[] = [root];
  let inIdx = n - 1;
  for (let i = n - 2; i >= 0; i--) {
    const child = new TreeNode(postorder[i]!);
    let parent = stack[stack.length - 1]!;
    if (parent.val !== inorder[inIdx]) {
      parent.right = child;
    } else {
      while (stack.length > 0 && stack[stack.length - 1]!.val === inorder[inIdx]) {
        parent = stack.pop()!;
        inIdx--;
      }
      parent.left = child;
    }
    stack.push(child);
  }
  return root;
}
