// Write your solution here. Keep exported names and signatures.
// L2
export function matchesFilter(metadata, filter) {
    throw new Error('TODO');
}
export class VectorStore {
    dim;
    // L1
    constructor(opts) {
        throw new Error('TODO');
    }
    add(r) {
        throw new Error('TODO');
    }
    count(namespace = 'default') {
        throw new Error('TODO');
    }
    // L1 (filter and minScore are L2, namespace is L3)
    search(vector, k, opts = {}) {
        throw new Error('TODO');
    }
    // L3
    get(id, namespace = 'default') {
        throw new Error('TODO');
    }
    upsert(r) {
        throw new Error('TODO');
    }
    delete(id, namespace = 'default') {
        throw new Error('TODO');
    }
    namespaces() {
        throw new Error('TODO');
    }
    toJSON() {
        throw new Error('TODO');
    }
    static fromJSON(json) {
        throw new Error('TODO');
    }
}
