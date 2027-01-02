// Write your solution here. Keep exported names and signatures.
// Tip: implement Span as a private class (for example `class SpanImpl implements Span`).
export class Tracer {
    constructor(opts) {
        throw new Error('TODO: implement Tracer');
    }
    // L1
    startSpan(name, parent) {
        throw new Error('TODO');
    }
    async run(name, fn, parent) {
        throw new Error('TODO');
    }
    spans() {
        throw new Error('TODO');
    }
    getSpan(id) {
        throw new Error('TODO');
    }
    // L3
    exportTree() {
        throw new Error('TODO');
    }
    slowestPath(rootId) {
        throw new Error('TODO');
    }
    selfTime(id) {
        throw new Error('TODO');
    }
    totals(rootId) {
        throw new Error('TODO');
    }
}
