// Write your solution here. Keep exported names and signatures.
// L1
export function tokenize(text) {
    throw new Error('TODO');
}
export class NaiveBayes {
    constructor(opts = {}) {
        throw new Error('TODO');
    }
    // L1
    fit(docs, labels) {
        throw new Error('TODO');
    }
    get classes() {
        throw new Error('TODO');
    }
    get vocabularySize() {
        throw new Error('TODO');
    }
    prior(cls) {
        throw new Error('TODO');
    }
    wordProb(word, cls) {
        throw new Error('TODO');
    }
    predict(text) {
        throw new Error('TODO');
    }
    // L2
    predictLogProba(text) {
        throw new Error('TODO');
    }
    predictProba(text) {
        throw new Error('TODO');
    }
    // L3
    topFeatures(cls, k) {
        throw new Error('TODO');
    }
    explain(text, k = 5) {
        throw new Error('TODO');
    }
}
