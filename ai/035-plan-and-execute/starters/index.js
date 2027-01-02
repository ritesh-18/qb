// Write your solution here. Keep exported names and signatures.
// L2
export class PlanFailedError extends Error {
    stepId;
    reason;
    results;
    constructor(stepId, reason, results) {
        super(`Plan failed at step "${stepId}": ${reason}`);
        this.stepId = stepId;
        this.reason = reason;
        this.results = results;
        this.name = 'PlanFailedError';
    }
}
// L1: duplicates. L3: unknown dependencies and cycles.
export function validatePlan(steps, completed = new Set()) {
    throw new Error('TODO');
}
export async function planAndExecute(opts) {
    throw new Error('TODO');
}
