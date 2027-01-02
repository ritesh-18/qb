// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// ---- Given: tree helpers for L3. These are finished; don't change them. ----
export class TreeNode {
    val;
    left;
    right;
    constructor(val, left = null, right = null) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
/** Builds a tree from LeetCode-style level order: `null` marks a missing child. */
export function fromArray(values) {
    if (values.length === 0 || values[0] == null)
        return null;
    const root = new TreeNode(values[0]);
    const queue = [root];
    let head = 0;
    let i = 1;
    while (head < queue.length && i < values.length) {
        const node = queue[head++];
        const l = values[i++];
        if (l != null)
            queue.push((node.left = new TreeNode(l)));
        if (i < values.length) {
            const r = values[i++];
            if (r != null)
                queue.push((node.right = new TreeNode(r)));
        }
    }
    return root;
}
/** The reverse of fromArray, with trailing nulls removed. */
export function toArray(root) {
    const out = [];
    const queue = [root];
    let head = 0;
    while (head < queue.length) {
        const node = queue[head++];
        out.push(node ? node.val : null);
        if (node)
            queue.push(node.left, node.right);
    }
    while (out.length > 0 && out[out.length - 1] === null)
        out.pop();
    return out;
}
// ---- end of given code ----
// L1 (and L2: O(n) time, O(1) extra space)
export function robCircle(nums) {
    throw new Error('TODO');
}
// L3
export function robTree(root) {
    throw new Error('TODO');
}
