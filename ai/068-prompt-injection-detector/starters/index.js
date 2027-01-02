// Write your solution here. Keep exported names and signatures.
/** Fill in the rules described in the README (ids, patterns, weights, sources). */
export const DEFAULT_RULES = [];
// L1
export function normalize(text) {
    throw new Error('TODO');
}
// L3
export function wrapUntrusted(text, source) {
    throw new Error('TODO');
}
export class InjectionDetector {
    threshold = 0.5;
    untrustedMultiplier = 1.5;
    constructor(opts = {}) {
        throw new Error('TODO');
    }
    // ---------- L1 ----------
    score(text) {
        throw new Error('TODO');
    }
    isSuspicious(text) {
        throw new Error('TODO');
    }
    // ---------- L2 ----------
    assess(input) {
        throw new Error('TODO');
    }
    // ---------- L3 ----------
    decide(input, policy = { sanitizeAt: 0.3, blockAt: 0.7 }) {
        throw new Error('TODO');
    }
}
