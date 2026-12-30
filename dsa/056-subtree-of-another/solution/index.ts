// Reference solution for 056. Same exports as src/index.ts.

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
 * Pre-order values with `null` for every missing child. This encoding is unambiguous, and a subtree's
 * encoding is one contiguous slice of its tree's encoding. Iterative, so deep trees are fine.
 */
function serialize(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const stack: (TreeNode | null)[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === null) {
      out.push(null);
      continue;
    }
    out.push(node.val);
    stack.push(node.right, node.left); // left is popped first
  }
  return out;
}

/** Knuth-Morris-Pratt: does `pattern` occur as a contiguous slice of `text`? O(n + m). */
function contains<T>(text: T[], pattern: T[]): boolean {
  if (pattern.length === 0) return true;
  // fail[i] = length of the longest proper prefix of pattern[0..i] that is also a suffix of it.
  const fail = new Array<number>(pattern.length).fill(0);
  for (let i = 1, k = 0; i < pattern.length; i++) {
    while (k > 0 && pattern[i] !== pattern[k]) k = fail[k - 1]!;
    if (pattern[i] === pattern[k]) k++;
    fail[i] = k;
  }
  for (let i = 0, k = 0; i < text.length; i++) {
    while (k > 0 && text[i] !== pattern[k]) k = fail[k - 1]!;
    if (text[i] === pattern[k]) k++;
    if (k === pattern.length) return true;
  }
  return false;
}

/** L1 + L2. Serialise both trees and search for one inside the other. */
export function isSubtree(root: TreeNode | null, sub: TreeNode | null): boolean {
  if (sub === null) return true; // the empty tree is a subtree of every tree
  if (root === null) return false;
  return contains(serialize(root), serialize(sub));
}

/**
 * L3. Give every distinct subtree shape a small integer id, built from (value, left id, right id).
 * Equal ids mean equal subtrees, and each key has constant size, so the whole pass is O(n).
 */
export function findDuplicateSubtrees(root: TreeNode | null): TreeNode[] {
  const order: TreeNode[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const node = stack.pop()!;
    order.push(node);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  const idOf = new Map<TreeNode, number>();
  const idByKey = new Map<string, number>();
  const seen = new Map<number, number>(); // id → how many times seen
  const result: TreeNode[] = [];
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i]!;
    const l = node.left ? idOf.get(node.left)! : 0;
    const r = node.right ? idOf.get(node.right)! : 0;
    const key = `${node.val},${l},${r}`;
    let id = idByKey.get(key);
    if (id === undefined) {
      id = idByKey.size + 1; // 0 is reserved for "no child"
      idByKey.set(key, id);
    }
    idOf.set(node, id);
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    if (count === 2) result.push(node);
  }
  return result;
}
