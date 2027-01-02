// Write your solution here. Keep exported names and signatures.
// L1
export function fnv1a(s) {
    throw new Error('TODO');
}
// L3
export function normalCdf(x) {
    throw new Error('TODO');
}
// L3
export function twoProportionZTest(c1, n1, c2, n2, alpha = 0.05) {
    throw new Error('TODO');
}
export class Experiment {
    id;
    constructor(id, variants) {
        this.id = id;
        throw new Error('TODO: implement Experiment');
    }
    // L1
    assign(userId) {
        throw new Error('TODO');
    }
    // L2
    recordExposure(userId) {
        throw new Error('TODO');
    }
    recordOutcome(userId, success) {
        throw new Error('TODO');
    }
    results() {
        throw new Error('TODO');
    }
    // L3
    analyze(control, alpha = 0.05) {
        throw new Error('TODO');
    }
}
