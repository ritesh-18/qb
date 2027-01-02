// Write your solution here. Keep exported names and signatures.
// ---------- L1 ----------
export function shingles(text, k = 3) {
    throw new Error('TODO');
}
export function jaccard(a, b) {
    throw new Error('TODO');
}
// ---------- L2 ----------
/** Value of every slot in the signature of an empty set. */
export const EMPTY_SLOT = 0xffffffff;
export class MinHasher {
    numHashes;
    seed;
    constructor(numHashes, seed = 1) {
        this.numHashes = numHashes;
        this.seed = seed;
        throw new Error('TODO');
    }
    signature(set) {
        throw new Error('TODO');
    }
    static estimate(a, b) {
        throw new Error('TODO');
    }
}
// ---------- L3 ----------
export class LSHIndex {
    bands = 0;
    rows = 0;
    constructor(opts) {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    add(id, signature) {
        throw new Error('TODO');
    }
    candidates(signature, excludeId) {
        throw new Error('TODO');
    }
    static threshold(bands, rows) {
        throw new Error('TODO');
    }
    static probability(s, bands, rows) {
        throw new Error('TODO');
    }
    static chooseBandsRows(numHashes, target) {
        throw new Error('TODO');
    }
}
export function findNearDuplicates(docs, opts) {
    throw new Error('TODO');
}
