// Write your solution here. Keep exported names and signatures.
// L3
export class BudgetExceededError extends Error {
    constructor(message) {
        super(message);
        this.name = 'BudgetExceededError';
    }
}
// L1
export function computeCost(usage, pricing) {
    throw new Error('TODO');
}
export class CostTracker {
    constructor(pricing) {
        throw new Error('TODO: implement CostTracker');
    }
    // L2
    record(event) {
        throw new Error('TODO');
    }
    total() {
        throw new Error('TODO');
    }
    byTenant() {
        throw new Error('TODO');
    }
    byFeature(tenant) {
        throw new Error('TODO');
    }
    report() {
        throw new Error('TODO');
    }
    // L3
    setBudget(tenant, limit, thresholds = [0.5, 0.8, 1]) {
        throw new Error('TODO');
    }
    onAlert(listener) {
        throw new Error('TODO');
    }
    remaining(tenant) {
        throw new Error('TODO');
    }
    guard(tenant, estimatedCost = 0) {
        throw new Error('TODO');
    }
    resetPeriod() {
        throw new Error('TODO');
    }
}
