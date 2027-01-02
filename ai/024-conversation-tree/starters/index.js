// Write your solution here. Keep exported names and signatures.
export class ConversationTree {
    constructor(opts = {}) {
        throw new Error('TODO: implement ConversationTree');
    }
    // ---------- L1 ----------
    add(parentId, role, content) {
        throw new Error('TODO');
    }
    get(id) {
        throw new Error('TODO');
    }
    children(id) {
        throw new Error('TODO');
    }
    pathTo(id) {
        throw new Error('TODO');
    }
    // ---------- L2 ----------
    edit(id, content) {
        throw new Error('TODO');
    }
    switchTo(id) {
        throw new Error('TODO');
    }
    activePath() {
        throw new Error('TODO');
    }
    siblingInfo(id) {
        throw new Error('TODO');
    }
    // ---------- L3 ----------
    exportThread(leafId) {
        throw new Error('TODO');
    }
    prune(id) {
        throw new Error('TODO');
    }
    stats() {
        throw new Error('TODO');
    }
}
