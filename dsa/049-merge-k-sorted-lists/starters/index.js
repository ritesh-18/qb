// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// ---- Given: linked-list helpers (finished code, shared with the tests) ----
export class ListNode {
    val;
    next;
    constructor(val = 0, next = null) {
        this.val = val;
        this.next = next;
    }
}
/** Builds a list from an array. Returns null for []. */
export function fromArray(values) {
    const dummy = new ListNode();
    let tail = dummy;
    for (const v of values) {
        tail.next = new ListNode(v);
        tail = tail.next;
    }
    return dummy.next;
}
/** Converts a list back to an array. Throws if the list has more than 10,000,000 nodes (or a cycle). */
export function toArray(head) {
    const out = [];
    for (let n = head; n; n = n.next) {
        if (out.length >= 10_000_000)
            throw new Error('toArray: list too long or has a cycle');
        out.push(n.val);
    }
    return out;
}
// ---- Your code ----
/**
 * L1 + L2: merge k sorted lists into one sorted list by relinking the existing nodes.
 * L2: O(N log k) time, where N is the total number of nodes.
 */
export function mergeKLists(lists) {
    throw new Error('TODO');
}
/** L3: lazily merge k sorted (possibly infinite) iterables into one sorted stream. */
export function* mergeSortedStreams(streams) {
    throw new Error('TODO');
}
