// Write your solution here. Keep exported names and signatures.
export class GatewayError extends Error {
    status;
    code;
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
        this.name = 'GatewayError';
    }
}
// L2
export function compose(middlewares, final) {
    throw new Error('TODO');
}
export class Gateway {
    constructor(opts) {
        throw new Error('TODO: implement Gateway');
    }
    // L1
    handle(req) {
        throw new Error('TODO');
    }
    // L3
    usage(keyId) {
        throw new Error('TODO');
    }
}
