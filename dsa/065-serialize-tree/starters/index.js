// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// ── Given: tree helpers (finished code, shared by the tests and your solution) ──
/** Given. A binary tree node. */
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
/** Given. Builds a tree from level-order values; `null` means "no node here" (LeetCode style). */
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
/** Given. Level-order values with `null` for gaps, trailing nulls removed. Inverse of `fromArray`. */
export function toArray(root) {
    const out = [];
    const queue = [root];
    for (let h = 0; h < queue.length; h++) {
        const node = queue[h] ?? null;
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
// ── Your code ──
/** L1 + L2. Turns any binary tree into a string. You choose the format. L2: O(n), no recursion. */
export function serialize(root) {
    throw new Error('TODO');
}
/** L1 + L2. Rebuilds the tree from the output of `serialize`. */
export function deserialize(data) {
    throw new Error('TODO');
}
/** L3. Compact format for a BST: preorder values joined by "," with no null markers ("" for an empty tree). */
export function serializeBST(root) {
    throw new Error('TODO');
}
/** L3. Rebuilds a BST from the output of `serializeBST`, in O(n). */
export function deserializeBST(data) {
    throw new Error('TODO');
}
