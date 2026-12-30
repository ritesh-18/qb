// Reference solution for 053. Same exports as src/index.ts.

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

/** Nodes in an order where every child comes before its parent (reversed pre-order), without recursion. */
function childrenFirst(root: TreeNode | null): TreeNode[] {
  const order: TreeNode[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  return order.reverse();
}

interface Info {
  height: number; // nodes on the longest downward path starting here
  down: TreeNode | null; // the child that path goes through
}

/** Height of every node, computed bottom-up in one pass. */
function heights(root: TreeNode | null): { order: TreeNode[]; info: Map<TreeNode, Info> } {
  const order = childrenFirst(root);
  const info = new Map<TreeNode, Info>();
  for (const node of order) {
    const l = node.left ? info.get(node.left)!.height : 0;
    const r = node.right ? info.get(node.right)!.height : 0;
    info.set(node, { height: 1 + Math.max(l, r), down: l >= r ? node.left : node.right });
  }
  return { order, info };
}

/** L1 + L2. The longest path bends at some node: left height + right height edges. Take the best bend. */
export function diameterOfBinaryTree(root: TreeNode | null): number {
  const { order, info } = heights(root);
  let best = 0;
  for (const node of order) {
    const l = node.left ? info.get(node.left)!.height : 0;
    const r = node.right ? info.get(node.right)!.height : 0;
    best = Math.max(best, l + r);
  }
  return best;
}

/** L3. Find the best bend node, then follow the `down` pointers on each side. */
export function diameterPath(root: TreeNode | null): number[] {
  if (!root) return [];
  const { order, info } = heights(root);
  let bend = root;
  let best = -1;
  for (const node of order) {
    const l = node.left ? info.get(node.left)!.height : 0;
    const r = node.right ? info.get(node.right)!.height : 0;
    if (l + r > best) {
      best = l + r;
      bend = node;
    }
  }
  const walk = (start: TreeNode | null): number[] => {
    const vals: number[] = [];
    for (let cur = start; cur; cur = info.get(cur)!.down) vals.push(cur.val);
    return vals;
  };
  return [...walk(bend.left).reverse(), bend.val, ...walk(bend.right)];
}
