// Write your solution here. Keep exported names and signatures.
export class Value {
    data = 0;
    grad = 0;
    op = '';
    prev = [];
    constructor(data, prev = [], op = '') {
        throw new Error('TODO: implement Value');
    }
    // L1
    add(other) {
        throw new Error('TODO');
    }
    mul(other) {
        throw new Error('TODO');
    }
    backward() {
        throw new Error('TODO');
    }
    // L2
    neg() {
        throw new Error('TODO');
    }
    sub(other) {
        throw new Error('TODO');
    }
    pow(n) {
        throw new Error('TODO');
    }
    div(other) {
        throw new Error('TODO');
    }
    exp() {
        throw new Error('TODO');
    }
    tanh() {
        throw new Error('TODO');
    }
    relu() {
        throw new Error('TODO');
    }
    topo() {
        throw new Error('TODO');
    }
    zeroGrad() {
        throw new Error('TODO');
    }
}
// L3
export function numericalGradient(f, xs, eps = 1e-5) {
    throw new Error('TODO');
}
export function relativeError(a, b) {
    throw new Error('TODO');
}
export function gradCheck(build, xs, opts = {}) {
    throw new Error('TODO');
}
