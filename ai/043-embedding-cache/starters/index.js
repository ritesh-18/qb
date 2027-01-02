// Write your solution here. Keep exported names and signatures.
export class EmbeddingCache {
    constructor(capacity, model = 'default') {
        throw new Error('TODO: implement EmbeddingCache');
    }
    // L1
    get size() {
        throw new Error('TODO');
    }
    has(text) {
        throw new Error('TODO');
    }
    get(text) {
        throw new Error('TODO');
    }
    set(text, vector) {
        throw new Error('TODO');
    }
    // L2
    static keyFor(text, model) {
        throw new Error('TODO');
    }
    get model() {
        throw new Error('TODO');
    }
    useModel(model) {
        throw new Error('TODO');
    }
    purgeOtherModels() {
        throw new Error('TODO');
    }
    // L3
    getMany(texts) {
        throw new Error('TODO');
    }
    async embedMany(texts, embed) {
        throw new Error('TODO');
    }
    toJSON() {
        throw new Error('TODO');
    }
    static fromJSON(data, capacity) {
        throw new Error('TODO');
    }
}
