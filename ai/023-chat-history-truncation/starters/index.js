// Write your solution here. Keep exported names and signatures.
/** Fixed cost per message for role and separators (L2). */
export const MESSAGE_OVERHEAD = 4;
/** Prefix of the summary message (L3). */
export const SUMMARY_PREFIX = 'Summary of the earlier conversation: ';
// ---------- L1 ----------
export class BufferMemory {
    constructor(maxMessages) {
        throw new Error('TODO: implement BufferMemory');
    }
    add(message) {
        throw new Error('TODO');
    }
    getMessages() {
        throw new Error('TODO');
    }
    clear() {
        throw new Error('TODO');
    }
}
export class TokenWindowMemory {
    constructor(opts) {
        throw new Error('TODO: implement TokenWindowMemory');
    }
    cost(m) {
        throw new Error('TODO');
    }
    add(message) {
        throw new Error('TODO');
    }
    getMessages() {
        throw new Error('TODO');
    }
    totalTokens() {
        throw new Error('TODO');
    }
}
export class SummaryMemory {
    constructor(opts) {
        throw new Error('TODO: implement SummaryMemory');
    }
    add(message) {
        throw new Error('TODO');
    }
    get summaryCalls() {
        throw new Error('TODO');
    }
    get currentSummary() {
        throw new Error('TODO');
    }
    async getMessages() {
        throw new Error('TODO');
    }
}
