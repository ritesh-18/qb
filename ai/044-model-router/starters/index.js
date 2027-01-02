// Write your solution here. Keep exported names and signatures.
export const TIERS = ['small', 'medium', 'large'];
// L3
export class BudgetExceededError extends Error {
    constructor(message) {
        super(message);
        this.name = 'BudgetExceededError';
    }
}
export class ModelRouter {
    constructor(rules, defaultTier, opts = {}) {
        throw new Error('TODO: implement ModelRouter');
    }
    // L1
    route(prompt) {
        throw new Error('TODO');
    }
    // L2 (L3 adds budget rules)
    async complete(prompt, models) {
        throw new Error('TODO');
    }
    // L3
    spentToday() {
        throw new Error('TODO');
    }
}
