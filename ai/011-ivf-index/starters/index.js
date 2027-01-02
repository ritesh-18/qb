// Write your solution here. Keep exported names and signatures.
// L1
export function l2sq(a, b) {
    throw new Error('TODO');
}
export function nearest(v, centroids) {
    throw new Error('TODO');
}
export function kMeans(vectors, k, opts) {
    throw new Error('TODO');
}
// L2
export class IVFIndex {
    nlist;
    constructor(opts) {
        throw new Error('TODO');
    }
    get trained() {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    train(vectors) {
        throw new Error('TODO');
    }
    add(id, vector) {
        throw new Error('TODO');
    }
    search(query, k, nprobe = 1) {
        throw new Error('TODO');
    }
    listSizes() {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
    resetStats() {
        throw new Error('TODO');
    }
    // L3
    driftRatio() {
        throw new Error('TODO');
    }
    needsRebuild(threshold = 1.5) {
        throw new Error('TODO');
    }
    rebuild() {
        throw new Error('TODO');
    }
}
// L3
export function bruteForce(data, query, k) {
    throw new Error('TODO');
}
export function evaluate(index, data, queries, k, nprobeValues) {
    throw new Error('TODO');
}
