// Write your solution here. Keep exported names and signatures.
export class StreamCache {
    constructor(opts) {
        throw new Error('TODO: implement StreamCache');
    }
    // L1 (L2: concurrent callers share one upstream stream; L3: failures and TTL)
    stream(prompt) {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
    // L3
    size() {
        throw new Error('TODO');
    }
    clear() {
        throw new Error('TODO');
    }
}
