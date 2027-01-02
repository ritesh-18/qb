// Write your solution here. Keep exported names and signatures.
export class RpmTpmLimiter {
    constructor(opts) {
        throw new Error('TODO: implement RpmTpmLimiter');
    }
    // L1 (L2 adds the token check)
    tryAcquire(estimatedTokens = 0) {
        throw new Error('TODO');
    }
    usage() {
        throw new Error('TODO');
    }
    // L2
    reconcile(lease, actualTokens) {
        throw new Error('TODO');
    }
    waitTimeMs(estimatedTokens = 0) {
        throw new Error('TODO');
    }
}
export class FairScheduler {
    constructor(opts) {
        throw new Error('TODO: implement FairScheduler');
    }
    submit(tenant, model, estimatedTokens) {
        throw new Error('TODO');
    }
    pump() {
        throw new Error('TODO');
    }
    reconcile(model, lease, actualTokens) {
        throw new Error('TODO');
    }
    queueLength(tenant) {
        throw new Error('TODO');
    }
}
