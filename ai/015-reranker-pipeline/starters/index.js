// Write your solution here. Keep exported names and signatures.
export class Reranker {
    constructor(scorer, opts = {}) {
        throw new Error('TODO: implement Reranker');
    }
    // L1 (batching and concurrency are L2, the cache is L3)
    async rerank(query, candidates, topN) {
        throw new Error('TODO');
    }
    // L3
    async rerankWithFallback(query, candidates, topN) {
        throw new Error('TODO');
    }
    cacheStats() {
        throw new Error('TODO');
    }
}
