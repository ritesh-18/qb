// Write your solution here. Keep exported names and signatures.
export class SSEParser {
    constructor(onEvent, opts = {}) {
        throw new Error('TODO: implement SSEParser');
    }
    // L3
    get lastEventId() {
        throw new Error('TODO');
    }
    // L3
    get retry() {
        throw new Error('TODO');
    }
    // L2
    get done() {
        throw new Error('TODO');
    }
    // L1 (strings); L2 (Uint8Array, any chunk boundary)
    push(chunk) {
        throw new Error('TODO');
    }
    end() {
        throw new Error('TODO');
    }
    // L3
    resetConnection() {
        throw new Error('TODO');
    }
}
export class SSEClient {
    constructor(opts) {
        throw new Error('TODO: implement SSEClient');
    }
    async run() {
        throw new Error('TODO');
    }
}
