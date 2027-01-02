// Write your solution here. Keep exported names and signatures.
// L2
export function sign(secret, timestamp, body) {
    throw new Error('TODO');
}
export function verifySignature(secret, body, headers, now, toleranceMs) {
    throw new Error('TODO');
}
export class JobApi {
    constructor(opts) {
        throw new Error('TODO: implement JobApi');
    }
    // L1 (L2 adds opts.webhookUrl)
    submit(input, opts) {
        throw new Error('TODO');
    }
    get(id) {
        throw new Error('TODO');
    }
    wait(id) {
        throw new Error('TODO');
    }
    // L2
    deliveries(id) {
        throw new Error('TODO');
    }
    // L3
    cancel(id) {
        throw new Error('TODO');
    }
    sweep() {
        throw new Error('TODO');
    }
}
