// Write your solution here. Keep exported names and signatures.
/** Seeded PRNG returning floats in [0, 1). (L3, but the MLP uses it from L2.) */
export function createRng(seed) {
    throw new Error('TODO');
}
// L1
export class Perceptron {
    constructor(inputs) {
        throw new Error('TODO: implement Perceptron');
    }
    get weights() {
        throw new Error('TODO');
    }
    get bias() {
        throw new Error('TODO');
    }
    predict(x) {
        throw new Error('TODO');
    }
    train(X, y, opts = {}) {
        throw new Error('TODO');
    }
}
// L2
export class MLP {
    inputs = 0;
    hidden = 0;
    constructor(opts) {
        throw new Error('TODO: implement MLP');
    }
    getParams() {
        throw new Error('TODO');
    }
    setParams(p) {
        throw new Error('TODO');
    }
    forward(x) {
        throw new Error('TODO');
    }
    predict(x) {
        throw new Error('TODO');
    }
    loss(X, y) {
        throw new Error('TODO');
    }
    gradients(X, y) {
        throw new Error('TODO');
    }
    step(X, y, lr) {
        throw new Error('TODO');
    }
    // L2 (full batch) and L3 (mini-batch with seeded shuffling)
    train(X, y, opts) {
        throw new Error('TODO');
    }
}
