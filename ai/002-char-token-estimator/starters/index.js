// Write your solution here. Keep exported names and signatures.
// L1
export function countWords(text) {
    throw new Error('TODO');
}
export function estimateTokens(text, method = 'max') {
    throw new Error('TODO');
}
export class TokenBudget {
    // L2
    constructor(models, opts = {}) {
        throw new Error('TODO');
    }
    promptTokens(prompt) {
        throw new Error('TODO');
    }
    check(model, prompt, maxOutputTokens) {
        throw new Error('TODO');
    }
    maxPromptTokens(model, maxOutputTokens) {
        throw new Error('TODO');
    }
    // L3
    cost(model, usage) {
        throw new Error('TODO');
    }
    worstCaseCost(model, prompt, maxOutputTokens) {
        throw new Error('TODO');
    }
    cheapestFitting(prompt, maxOutputTokens) {
        throw new Error('TODO');
    }
}
