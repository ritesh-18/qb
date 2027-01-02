// Write your solution here. Keep exported names and signatures.
// L1
export function dot(a, b) {
    throw new Error('TODO');
}
export function norm(a) {
    throw new Error('TODO');
}
export function cosine(a, b) {
    throw new Error('TODO');
}
export function normalize(a) {
    throw new Error('TODO');
}
// L2
export class VectorMatrix {
    dim;
    constructor(dim, capacity = 16) {
        this.dim = dim;
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    add(v) {
        throw new Error('TODO');
    }
    row(i) {
        throw new Error('TODO');
    }
    topK(query, k) {
        throw new Error('TODO');
    }
    topKBatch(queries, k) {
        throw new Error('TODO');
    }
    bytes() {
        throw new Error('TODO');
    }
}
// L3
export function quantizeInt8(v) {
    throw new Error('TODO');
}
export function dequantize(q) {
    throw new Error('TODO');
}
export class Int8Matrix {
    dim;
    constructor(dim) {
        this.dim = dim;
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    add(v) {
        throw new Error('TODO');
    }
    topK(query, k) {
        throw new Error('TODO');
    }
    bytes() {
        throw new Error('TODO');
    }
}
export function recallAtK(truth, approx) {
    throw new Error('TODO');
}
