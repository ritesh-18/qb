// Write your solution here. Keep exported names and signatures.
// L1
export function normalizePrompt(prompt) {
    throw new Error('TODO');
}
// L2
export function cosineSimilarity(a, b) {
    throw new Error('TODO');
}
export class SemanticCache {
    constructor(opts = {}) {
        throw new Error('TODO: implement SemanticCache');
    }
    // L1
    get size() {
        throw new Error('TODO');
    }
    get(prompt, model) {
        throw new Error('TODO');
    }
    /** Returns true if stored. L3 adds the rules for refusing to store. */
    set(prompt, model, response, meta = {}) {
        throw new Error('TODO');
    }
    // L2
    lookup(prompt, model) {
        throw new Error('TODO');
    }
    // L3
    stats() {
        throw new Error('TODO');
    }
}
