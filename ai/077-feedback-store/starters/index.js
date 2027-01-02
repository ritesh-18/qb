// Write your solution here. Keep exported names and signatures.
// node:crypto is available (for example createHash('sha256')).
// L3
export function normalizeInput(s) {
    throw new Error('TODO');
}
export class FeedbackStore {
    constructor(opts) {
        throw new Error('TODO: implement FeedbackStore');
    }
    // L1
    registerResponse(r) {
        throw new Error('TODO');
    }
    record(f) {
        throw new Error('TODO');
    }
    counts(responseId) {
        throw new Error('TODO');
    }
    // L2
    byPromptVersion(opts = {}) {
        throw new Error('TODO');
    }
    // L3
    evalCases() {
        throw new Error('TODO');
    }
    createEvalCases() {
        throw new Error('TODO');
    }
}
