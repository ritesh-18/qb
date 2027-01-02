// Write your solution here. Keep exported names and signatures.
export class CancelledError extends Error {
    reason;
    constructor(reason) {
        super('stream cancelled');
        this.reason = reason;
        this.name = 'CancelledError';
    }
}
export class StreamBuffer {
    constructor(opts = {}) {
        throw new Error('TODO: implement StreamBuffer');
    }
    // L1
    static fromProducer(produce, opts = {}) {
        throw new Error('TODO');
    }
    get state() {
        throw new Error('TODO');
    }
    push(item) {
        throw new Error('TODO');
    }
    end() {
        throw new Error('TODO');
    }
    [Symbol.asyncIterator]() {
        throw new Error('TODO');
    }
    // L2
    get paused() {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
    // L3
    get signal() {
        throw new Error('TODO');
    }
    fail(err) {
        throw new Error('TODO');
    }
    cancel(reason = 'cancelled') {
        throw new Error('TODO');
    }
}
