// Write your solution here. Keep exported names and signatures.
export const START = '__start__';
export const END = '__end__';
export class GraphRecursionError extends Error {
    constructor(limit) {
        super(`Graph exceeded maxSteps (${limit}) without reaching END`);
        this.name = 'GraphRecursionError';
    }
}
// L2
export function appendReducer(current, update) {
    throw new Error('TODO');
}
// L3
export class MemoryCheckpointer {
    put(threadId, cp) {
        throw new Error('TODO');
    }
    list(threadId) {
        throw new Error('TODO');
    }
    clear(threadId) {
        throw new Error('TODO');
    }
}
export class StateGraph {
    constructor(opts = {}) {
        throw new Error('TODO');
    }
    addNode(name, fn) {
        throw new Error('TODO');
    }
    addEdge(from, to) {
        throw new Error('TODO');
    }
    // L2
    addConditionalEdges(from, router, pathMap) {
        throw new Error('TODO');
    }
    // checkpointer: L3
    compile(opts = {}) {
        throw new Error('TODO');
    }
}
export class CompiledGraph {
    // threadId: L3
    async invoke(input, opts = {}) {
        throw new Error('TODO');
    }
    // L3
    async resume(threadId, opts = {}) {
        throw new Error('TODO');
    }
    // L3
    getHistory(threadId) {
        throw new Error('TODO');
    }
}
