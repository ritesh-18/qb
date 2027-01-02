// Write your solution here. Keep exported names and signatures.
// L1
export function buildRewritePrompt(history, question, maxHistory = 6) {
    throw new Error('TODO');
}
// L2
export function buildExpandPrompt(question, n) {
    throw new Error('TODO');
}
export function parseQueryList(text) {
    throw new Error('TODO');
}
// L3
export function buildHydePrompt(question) {
    throw new Error('TODO');
}
export class QueryRewriter {
    constructor(opts) {
        throw new Error('TODO: implement QueryRewriter');
    }
    // L1
    async rewrite(history, question) {
        throw new Error('TODO');
    }
    // L2
    async expand(question, n) {
        throw new Error('TODO');
    }
    async multiSearch(question, n, k) {
        throw new Error('TODO');
    }
    // L3
    async hydeSearch(question, k) {
        throw new Error('TODO');
    }
}
