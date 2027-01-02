// Write your solution here. Keep exported names and signatures.
// L1
export function fitSimple(xs, ys) {
    throw new Error('TODO');
}
// L1
export function mse(yTrue, yPred) {
    throw new Error('TODO');
}
// L1
export function r2Score(yTrue, yPred) {
    throw new Error('TODO');
}
// L2
export class LinearRegression {
    constructor(opts) {
        throw new Error('TODO');
    }
    /** `validation` is L3 (early stopping). */
    fit(X, y, validation) {
        throw new Error('TODO');
    }
    predict(X) {
        throw new Error('TODO');
    }
    /** Weights in the ORIGINAL feature scale. */
    get weights() {
        throw new Error('TODO');
    }
    get bias() {
        throw new Error('TODO');
    }
    get lossHistory() {
        throw new Error('TODO');
    }
    // L3
    get valLossHistory() {
        throw new Error('TODO');
    }
    get bestEpoch() {
        throw new Error('TODO');
    }
    get epochsRun() {
        throw new Error('TODO');
    }
}
