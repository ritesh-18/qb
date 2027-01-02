// Write your solution here. Keep exported names and signatures.
// ---------- L1 ----------
export class JsonStreamSplitter {
    constructor() {
        throw new Error('TODO: implement JsonStreamSplitter');
    }
    push(chunk) {
        throw new Error('TODO');
    }
    get pending() {
        throw new Error('TODO');
    }
    end() {
        throw new Error('TODO');
    }
}
// ---------- L2 ----------
export function parsePartialJson(text) {
    throw new Error('TODO');
}
// ---------- L3 ----------
export class PartialJsonStream {
    constructor(onUpdate) {
        throw new Error('TODO: implement PartialJsonStream');
    }
    push(chunk) {
        throw new Error('TODO');
    }
    snapshot() {
        throw new Error('TODO');
    }
}
