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

/** Children before parents, without recursion: reverse of a (node, left, right)-push preorder. */
function postOrderNodes(root: TreeNode): TreeNode[] {
  const order: TreeNode[] = [];
  const stack: TreeNode[] = [root];
  while (stack.length > 0) {
    const n = stack.pop()!;
    order.push(n);
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  return order.reverse();
}

interface Analysis {
  bestSum: number;
  top: TreeNode; // the highest node of the best path
  gain: Map<TreeNode, number>; // best sum of a downward path starting at the node
  next: Map<TreeNode, TreeNode | null>; // which child that downward path continues into
}

// gain(n) = n.val + max(0, gain(left), gain(right))   ← a path a parent can extend
// through(n) = n.val + max(0, gain(left)) + max(0, gain(right))   ← a path that bends at n
function analyse(root: TreeNode | null): Analysis {
  if (root === null) throw new RangeError('the tree is empty');
  const gain = new Map<TreeNode, number>();
  const next = new Map<TreeNode, TreeNode | null>();
  let bestSum = -Infinity;
  let top: TreeNode = root;
  for (const n of postOrderNodes(root)) {
    const gl = n.left ? Math.max(0, gain.get(n.left)!) : 0;
    const gr = n.right ? Math.max(0, gain.get(n.right)!) : 0;
    const through = n.val + gl + gr;
    if (through > bestSum) {
      bestSum = through;
      top = n;
    }
    if (gl >= gr && gl > 0) {
      gain.set(n, n.val + gl);
      next.set(n, n.left);
    } else if (gr > 0) {
      gain.set(n, n.val + gr);
      next.set(n, n.right);
    } else {
      gain.set(n, n.val);
      next.set(n, null);
    }
  }
  return { bestSum, top, gain, next };
}

export function maxPathSum(root: TreeNode | null): number {
  return analyse(root).bestSum;
}

// L3: same pass, then walk down the recorded choices from the top node on both sides.
export function maxPathNodes(root: TreeNode | null): TreeNode[] {
  const { top, gain, next } = analyse(root);
  const down = (start: TreeNode | null): TreeNode[] => {
    const out: TreeNode[] = [];
    if (start === null || gain.get(start)! <= 0) return out;
    for (let n: TreeNode | null = start; n !== null; n = next.get(n) ?? null) out.push(n);
    return out;
  };
  return [...down(top.left).reverse(), top, ...down(top.right)];
}
