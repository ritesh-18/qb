// Write your solution here. Keep exported names and signatures.
export class KnowledgeGraph {
    constructor() {
        throw new Error('TODO: implement KnowledgeGraph');
    }
    // L1
    add(s, p, o) {
        throw new Error('TODO');
    }
    has(s, p, o) {
        throw new Error('TODO');
    }
    remove(s, p, o) {
        throw new Error('TODO');
    }
    get size() {
        throw new Error('TODO');
    }
    query(pattern = {}) {
        throw new Error('TODO');
    }
    // L2
    neighbors(entity) {
        throw new Error('TODO');
    }
    twoHop(start, p1, p2) {
        throw new Error('TODO');
    }
    findPaths(from, to, maxHops = 2) {
        throw new Error('TODO');
    }
    // L3
    resolve(name) {
        throw new Error('TODO');
    }
    addAlias(alias, canonical) {
        throw new Error('TODO');
    }
    merge(keep, drop) {
        throw new Error('TODO');
    }
    aliasesOf(entity) {
        throw new Error('TODO');
    }
}
