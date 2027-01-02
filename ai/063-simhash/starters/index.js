// Write your solution here. Keep exported names and signatures.
// ---------- L1 ----------
export function fnv1a64(s) {
    throw new Error('TODO');
}
export function tokenize(text) {
    throw new Error('TODO');
}
export function simhash(text) {
    throw new Error('TODO');
}
// ---------- L2 ----------
export function hammingDistance(a, b) {
    throw new Error('TODO');
}
export function isNearDuplicate(a, b, maxDistance = 3) {
    throw new Error('TODO');
}
export class SimHashIndex {
    maxDistance = 0;
    blocks = 0;
    constructor(maxDistance = 3, blocks = maxDistance + 1) {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    get lastQueryCandidates() {
        throw new Error('TODO');
    }
    add(id, hash) {
        throw new Error('TODO');
    }
    query(hash) {
        throw new Error('TODO');
    }
}
