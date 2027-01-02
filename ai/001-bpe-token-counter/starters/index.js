// Write your solution here. Keep exported names and signatures.
export class BPETokenizer {
    constructor(merges) {
        throw new Error('TODO: implement BPETokenizer');
    }
    // L2
    static train(corpus, vocabSize) {
        throw new Error('TODO');
    }
    get merges() {
        throw new Error('TODO');
    }
    get vocabSize() {
        throw new Error('TODO');
    }
    // L1
    encode(text) {
        throw new Error('TODO');
    }
    decode(ids) {
        throw new Error('TODO');
    }
    count(text) {
        throw new Error('TODO');
    }
    // L3
    countMessages(messages) {
        throw new Error('TODO');
    }
    fitToBudget(messages, maxTokens) {
        throw new Error('TODO');
    }
    cacheStats() {
        throw new Error('TODO');
    }
}
