// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// ---- Given: helpers (finished code, shared with the tests) ----
export class RandomNode {
    val;
    next;
    random;
    constructor(val = 0, next = null, random = null) {
        this.val = val;
        this.next = next;
        this.random = random;
    }
}
/**
 * Builds a list from [value, randomIndex] pairs. randomIndex is the 0-based position
 * of the node that `random` points to, or null.
 */
export function fromPairs(pairs) {
    const nodes = pairs.map(([v]) => new RandomNode(v));
    nodes.forEach((n, i) => {
        n.next = nodes[i + 1] ?? null;
        const r = pairs[i][1];
        if (r !== null) {
            const target = nodes[r];
            if (!target)
                throw new RangeError(`random index ${r} is out of range`);
            n.random = target;
        }
    });
    return nodes[0] ?? null;
}
/** Converts a list back to [value, randomIndex] pairs. Throws if a random pointer leaves the list. */
export function toPairs(head) {
    const index = new Map();
    const nodes = [];
    for (let n = head; n; n = n.next) {
        if (nodes.length >= 10_000_000)
            throw new Error('toPairs: list too long or has a cycle');
        index.set(n, nodes.length);
        nodes.push(n);
    }
    return nodes.map((n) => {
        if (n.random === null)
            return [n.val, null];
        const i = index.get(n.random);
        if (i === undefined)
            throw new Error('toPairs: a random pointer points outside the list');
        return [n.val, i];
    });
}
export class RandomTreeNode {
    val;
    left;
    right;
    random;
    constructor(val = 0, left = null, right = null, random = null) {
        this.val = val;
        this.left = left;
        this.right = right;
        this.random = random;
    }
}
/**
 * Describes a tree as a pre-order list of [val, leftIndex, rightIndex, randomIndex],
 * where each index is a node's position in that same pre-order list (or null).
 * Two trees with equal descriptions have the same shape, values and random links.
 * Iterative, so it works on very deep trees. Throws if a random pointer leaves the tree.
 */
export function describeTree(root) {
    const order = [];
    const stack = root ? [root] : [];
    while (stack.length) {
        const n = stack.pop();
        order.push(n);
        if (n.right)
            stack.push(n.right);
        if (n.left)
            stack.push(n.left);
    }
    const index = new Map(order.map((n, i) => [n, i]));
    const idx = (n) => {
        if (n === null)
            return null;
        const i = index.get(n);
        if (i === undefined)
            throw new Error('describeTree: a random pointer points outside the tree');
        return i;
    };
    return order.map((n) => [n.val, idx(n.left), idx(n.right), idx(n.random)]);
}
// ---- Your code ----
/**
 * L1 + L2: return a deep copy of the list. The copy has new nodes only; its `next` and
 * `random` pointers point into the copy, never into the original.
 * L2: O(1) extra space besides the copy itself (no Map), no recursion,
 * and the original list must be exactly as it was when you return.
 */
export function copyRandomList(head) {
    throw new Error('TODO');
}
/** L3: deep copy a binary tree whose nodes also have a `random` pointer to any node in the tree (or null). */
export function copyRandomTree(root) {
    throw new Error('TODO');
}
