// Write your solution here. Keep exported names and signatures.
export class ShapeError extends Error {
    name = 'ShapeError';
}
export class Matrix {
    rows;
    cols;
    /** Row-major storage: element (i, j) lives at data[i * cols + j]. */
    data;
    // L1
    constructor(rows, cols, data) {
        throw new Error('TODO');
    }
    static from(arr) {
        throw new Error('TODO');
    }
    static zeros(rows, cols) {
        throw new Error('TODO');
    }
    get shape() {
        throw new Error('TODO');
    }
    get(i, j) {
        throw new Error('TODO');
    }
    set(i, j, v) {
        throw new Error('TODO');
    }
    toArray() {
        throw new Error('TODO');
    }
    matmul(other) {
        throw new Error('TODO');
    }
    transpose() {
        throw new Error('TODO');
    }
    // L1: same shape only. L2: scalars and broadcasting.
    add(other) {
        throw new Error('TODO');
    }
    // L2
    sub(other) {
        throw new Error('TODO');
    }
    mul(other) {
        throw new Error('TODO');
    }
    div(other) {
        throw new Error('TODO');
    }
    map(fn) {
        throw new Error('TODO');
    }
    sum(axis) {
        throw new Error('TODO');
    }
    mean(axis) {
        throw new Error('TODO');
    }
}
// L3
export function erf(x) {
    throw new Error('TODO');
}
// L3
export function gelu(x, approximate = 'none') {
    throw new Error('TODO');
}
// L3
export function layerNorm(x, gamma, beta, eps = 1e-5) {
    throw new Error('TODO');
}
