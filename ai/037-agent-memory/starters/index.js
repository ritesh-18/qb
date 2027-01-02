// Write your solution here. Keep exported names and signatures.
// L1
export function cosine(a, b) {
    throw new Error('TODO');
}
// L3
export function redactPII(text) {
    throw new Error('TODO');
}
export class AgentMemory {
    constructor(opts) {
        throw new Error('TODO: implement AgentMemory');
    }
    // L1 (L2 adds merging; L3 adds ttlMs and redaction)
    async remember(text, opts = {}) {
        throw new Error('TODO');
    }
    // L1 (L2 adds recency decay; L3 skips expired facts)
    async recall(query, k) {
        throw new Error('TODO');
    }
    get(id) {
        throw new Error('TODO');
    }
    size() {
        throw new Error('TODO');
    }
    // L3
    forget(id) {
        throw new Error('TODO');
    }
    sweep() {
        throw new Error('TODO');
    }
}
