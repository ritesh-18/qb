// Write your solution here. Keep exported names and signatures.
export class MessageAggregator {
    constructor(opts = {}) {
        throw new Error('TODO: implement MessageAggregator');
    }
    // ---------- L1 ----------
    push(chunk) {
        throw new Error('TODO');
    }
    get text() {
        throw new Error('TODO');
    }
    // ---------- L2 ----------
    toolCalls() {
        throw new Error('TODO');
    }
    parsedToolCalls() {
        throw new Error('TODO');
    }
    // ---------- L3 ----------
    get finishReason() {
        throw new Error('TODO');
    }
    result() {
        throw new Error('TODO');
    }
}
