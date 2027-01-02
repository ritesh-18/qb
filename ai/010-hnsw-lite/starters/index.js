// Write your solution here. Keep exported names and signatures.
// L1
export function l2sq(a, b) {
    throw new Error('TODO');
}
export class NSW {
    constructor(opts = {}) {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    add(id, vector) {
        throw new Error('TODO');
    }
    greedySearch(query) {
        throw new Error('TODO');
    }
    search(query, k, ef = Math.max(k, 16)) {
        throw new Error('TODO');
    }
    neighbors(id, level = 0) {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
    resetStats() {
        throw new Error('TODO');
    }
}
// L2
export class HNSW {
    constructor(opts) {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    get maxLevel() {
        throw new Error('TODO');
    }
    levelOf(id) {
        throw new Error('TODO');
    }
    add(id, vector) {
        throw new Error('TODO');
    }
    search(query, k, efSearch = Math.max(k, 16)) {
        throw new Error('TODO');
    }
    neighbors(id, level = 0) {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
    resetStats() {
        throw new Error('TODO');
    }
}
// L3
export function bruteForce(data, query, k) {
    throw new Error('TODO');
}
export function recallAt(index, data, queries, k, ef) {
    throw new Error('TODO');
}
export function sweepEf(index, data, queries, k, efValues) {
    throw new Error('TODO');
}
export function tuneEf(index, data, queries, k, targetRecall, efValues) {
    throw new Error('TODO');
}
