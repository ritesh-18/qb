// Write your solution here. Keep exported names and signatures.
export const FINISH = 'FINISH';
export class MaxTurnsError extends Error {
    trace;
    constructor(trace) {
        super(`Supervisor did not finish within ${trace.length} turns`);
        this.trace = trace;
        this.name = 'MaxTurnsError';
    }
}
// L2
export class HandoffLimitError extends Error {
    trace;
    constructor(trace) {
        super(`Too many handoffs: ${trace.join(' -> ')}`);
        this.trace = trace;
        this.name = 'HandoffLimitError';
    }
}
export class Supervisor {
    constructor(opts) {
        throw new Error('TODO');
    }
    async run(task) {
        throw new Error('TODO');
    }
    // L3
    async fanOut(task, workerNames, opts = {}) {
        throw new Error('TODO');
    }
}
