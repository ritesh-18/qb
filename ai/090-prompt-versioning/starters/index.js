// Write your solution here. Keep exported names and signatures.
export class NotFoundError extends Error {
    constructor(message) {
        super(message);
        this.name = 'NotFoundError';
    }
}
export class PromptRegistry {
    constructor(opts) {
        throw new Error('TODO: implement PromptRegistry');
    }
    // L1
    register(name, template, note) {
        throw new Error('TODO');
    }
    get(name, ref) {
        throw new Error('TODO');
    }
    list(name) {
        throw new Error('TODO');
    }
    render(name, vars, ref) {
        throw new Error('TODO');
    }
    // L2
    setLabel(name, label, version) {
        throw new Error('TODO');
    }
    labels(name) {
        throw new Error('TODO');
    }
    diff(name, from, to) {
        throw new Error('TODO');
    }
    // L3
    rollback(name, label) {
        throw new Error('TODO');
    }
    recordUsage(name, version, usage) {
        throw new Error('TODO');
    }
    stats(name) {
        throw new Error('TODO');
    }
}
