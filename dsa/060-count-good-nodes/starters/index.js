// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// The tree helpers at the top are finished code: use them, don't change them.
// ── Given: tree helpers (finished code; the tests use them too) ──────────────
export class TreeNode {
    val;
    left;
    right;
    constructor(val = 0, left = null, right = null) {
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
export function fromArray(values) {
    const first = values[0];
    if (first === undefined || first === null)
        return null;
    const root = new TreeNode(first);
    const queue = [root];
    let head = 0;
    let i = 1;
    while (i < values.length && head < queue.length) {
        const node = queue[head++];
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
export function toArray(root) {
    if (!root)
        return [];
    const out = [];
    const queue = [root];
    for (let head = 0; head < queue.length; head++) {
        const node = queue[head];
        if (node === null) {
            out.push(null);
            continue;
        }
        out.push(node.val);
        queue.push(node.left, node.right);
    }
    while (out.length > 0 && out[out.length - 1] === null)
        out.pop();
    return out;
}
// ── Your code ────────────────────────────────────────────────────────────────
/** L1 + L2. Count nodes whose value is >= every value on the path from the root to them. L2: O(n), no recursion. */
export function goodNodes(root) {
    throw new Error('TODO');
}
/**
 * L3. Count nodes that have AT MOST k ancestors with a strictly greater value.
 * k = 0 is the same as goodNodes. Throws RangeError if k is negative or not an integer.
 */
export function goodNodesWithK(root, k) {
    throw new Error('TODO');
}
