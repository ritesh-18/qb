// Write your solution here. Keep exported names and signatures.
export class TimeoutError extends Error {
    ms;
    constructor(ms) {
        super(`no chunk within ${ms}ms`);
        this.ms = ms;
        this.name = 'TimeoutError';
    }
}
export class AbortError extends Error {
    constructor() {
        super('stream aborted');
        this.name = 'AbortError';
    }
}
// ---------- L1 ----------
export function map(src, fn) {
    throw new Error('TODO');
}
export function filter(src, pred) {
    throw new Error('TODO');
}
export function take(src, n) {
    throw new Error('TODO');
}
export async function toArray(src) {
    throw new Error('TODO');
}
// ---------- L2 ----------
export function merge(...sources) {
    throw new Error('TODO');
}
export function tee(src, n = 2) {
    throw new Error('TODO');
}
// ---------- L3 ----------
export function withTimeout(src, ms) {
    throw new Error('TODO');
}
export function withAbort(src, signal) {
    throw new Error('TODO');
}
