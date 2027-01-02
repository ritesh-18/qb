// Write your solution here. Keep exported names and signatures.
// ---------- L2 ----------
export function validateArgs(args, schema) {
    throw new Error('TODO');
}
export class ToolRegistry {
    constructor(opts = {}) {
        throw new Error('TODO: implement ToolRegistry');
    }
    // ---------- L1 ----------
    register(def) {
        throw new Error('TODO');
    }
    unregister(name) {
        throw new Error('TODO');
    }
    has(name) {
        throw new Error('TODO');
    }
    list() {
        throw new Error('TODO');
    }
    // ---------- L2 (L3 adds permissions, timeouts, audit) ----------
    async call(name, args, ctx = {}) {
        throw new Error('TODO');
    }
    // ---------- L3 ----------
    auditLog() {
        throw new Error('TODO');
    }
}
