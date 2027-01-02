// Write your solution here. Keep exported names and signatures.
// L1
export function sigmoid(x) {
    throw new Error('TODO');
}
// L1
export function logLoss(yTrue, probs) {
    throw new Error('TODO');
}
// L1 (the l2 option: L2)
export class LogisticRegression {
    constructor(opts) {
        throw new Error('TODO');
    }
    fit(X, y) {
        throw new Error('TODO');
    }
    predictProba(X) {
        throw new Error('TODO');
    }
    /** The threshold argument is L2. */
    predict(X, threshold = 0.5) {
        throw new Error('TODO');
    }
    get weights() {
        throw new Error('TODO');
    }
    get bias() {
        throw new Error('TODO');
    }
    get lossHistory() {
        throw new Error('TODO');
    }
}
// L2
export function binaryMetrics(yTrue, yPred) {
    throw new Error('TODO');
}
// L3
export class SoftmaxRegression {
    constructor(opts) {
        throw new Error('TODO');
    }
    fit(X, y, numClasses) {
        throw new Error('TODO');
    }
    predictProba(X) {
        throw new Error('TODO');
    }
    predict(X) {
        throw new Error('TODO');
    }
    /** One weight row per class: weights[c][j]. */
    get weights() {
        throw new Error('TODO');
    }
    get biases() {
        throw new Error('TODO');
    }
    get lossHistory() {
        throw new Error('TODO');
    }
}
