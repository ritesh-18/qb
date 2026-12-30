// Reference solution for 113 · House Robber II.

// ---- Given: tree helpers (same code as in src/index.ts) ----
export class TreeNode {
  constructor(
    public val: number,
    public left: TreeNode | null = null,
    public right: TreeNode | null = null,
  ) {}
}

/** Builds a tree from LeetCode-style level order: `null` marks a missing child. */
export function fromArray(values: (number | null)[]): TreeNode | null {
  if (values.length === 0 || values[0] == null) return null;
  const root = new TreeNode(values[0]);
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;
  while (head < queue.length && i < values.length) {
    const node = queue[head++]!;
    const l = values[i++];
    if (l != null) queue.push((node.left = new TreeNode(l)));
    if (i < values.length) {
      const r = values[i++];
      if (r != null) queue.push((node.right = new TreeNode(r)));
    }
  }
  return root;
}

/** The reverse of fromArray, with trailing nulls removed. */
export function toArray(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++]!;
    out.push(node ? node.val : null);
    if (node) queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}
// ---- end of given code ----

function validate(nums: number[]): void {
  for (const x of nums) {
    if (!Number.isFinite(x) || x < 0) throw new RangeError('amounts must be non-negative numbers');
  }
}

// The straight-line House Robber on nums[from..to] (inclusive), O(1) space.
function robRange(nums: number[], from: number, to: number): number {
  let skip = 0;
  let take = 0;
  for (let i = from; i <= to; i++) {
    const next = Math.max(take, skip + nums[i]!);
    skip = take;
    take = next;
  }
  return take;
}

// L1 + L2: the first and last house can't both be robbed, so solve two straight streets.
export function robCircle(nums: number[]): number {
  validate(nums);
  const n = nums.length;
  if (n === 0) return 0;
  if (n === 1) return nums[0]!;
  return Math.max(robRange(nums, 0, n - 2), robRange(nums, 1, n - 1));
}

// L3: for each node, [best if robbed, best if not robbed]. Iterative post-order, so deep trees are safe.
export function robTree(root: TreeNode | null): number {
  if (!root) return 0;
  const order: TreeNode[] = [];
  const stack: TreeNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (!Number.isFinite(node.val) || node.val < 0) {
      throw new RangeError('amounts must be non-negative numbers');
    }
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  // `order` lists every parent before its children, so walk it backwards.
  const withNode = new Map<TreeNode, number>();
  const withoutNode = new Map<TreeNode, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i]!;
    const l = node.left;
    const r = node.right;
    const lWith = l ? withNode.get(l)! : 0;
    const lWithout = l ? withoutNode.get(l)! : 0;
    const rWith = r ? withNode.get(r)! : 0;
    const rWithout = r ? withoutNode.get(r)! : 0;
    withNode.set(node, node.val + lWithout + rWithout);
    withoutNode.set(node, Math.max(lWith, lWithout) + Math.max(rWith, rWithout));
  }
  return Math.max(withNode.get(root)!, withoutNode.get(root)!);
}
