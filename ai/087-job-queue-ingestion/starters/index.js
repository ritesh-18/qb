// Write your solution here. Keep exported names and signatures.
export class IngestionQueue {
    constructor(opts) {
        throw new Error('TODO: implement IngestionQueue');
    }
    // L1 (L3: may return 'duplicate')
    enqueue(doc) {
        throw new Error('TODO');
    }
    drain() {
        throw new Error('TODO');
    }
    // L2
    deadLetters() {
        throw new Error('TODO');
    }
    retryDeadLetters() {
        throw new Error('TODO');
    }
    // L3
    progress() {
        throw new Error('TODO');
    }
    onProgress(listener) {
        throw new Error('TODO');
    }
}
