// Write your solution here. Keep exported names and signatures.
export const BOS = '<s>';
export const EOS = '</s>';
export class NGramModel {
    order = 0;
    k = 0;
    constructor(order = 2, opts = {}) {
        throw new Error('TODO');
    }
    // ---------- L1 ----------
    train(sentences) {
        throw new Error('TODO');
    }
    count(context, word) {
        throw new Error('TODO');
    }
    contextCount(context) {
        throw new Error('TODO');
    }
    // L1 (k = 0) and L2 (k > 0)
    prob(context, word) {
        throw new Error('TODO');
    }
    // ---------- L2 ----------
    get vocabSize() {
        throw new Error('TODO');
    }
    perplexity(sentences) {
        throw new Error('TODO');
    }
    // ---------- L3 ----------
    nextCounts(context) {
        throw new Error('TODO');
    }
    generate(opts) {
        throw new Error('TODO');
    }
}
