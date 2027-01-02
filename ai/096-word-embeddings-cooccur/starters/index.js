// Write your solution here. Keep exported names and signatures.
/** Seeded PRNG returning floats in [0, 1). Use it to initialise power iteration (L3). */
export function createRng(seed) {
    throw new Error('TODO');
}
// L1
export function tokenize(text) {
    throw new Error('TODO');
}
// L3
export function cosine(a, b) {
    throw new Error('TODO');
}
// L3
export function topSingular(matrix, k, opts = {}) {
    throw new Error('TODO');
}
// L3
export function analogy(vectors, a, b, c, k = 1) {
    throw new Error('TODO');
}
export class CooccurrenceModel {
    vocab = [];
    // L1
    static fromText(text, opts) {
        throw new Error('TODO');
    }
    indexOf(word) {
        throw new Error('TODO');
    }
    count(a, b) {
        throw new Error('TODO');
    }
    matrix() {
        throw new Error('TODO');
    }
    // L2
    ppmi(opts = {}) {
        throw new Error('TODO');
    }
    // L3
    embed(dim, opts = {}) {
        throw new Error('TODO');
    }
    vector(word) {
        throw new Error('TODO');
    }
    vectorsMap() {
        throw new Error('TODO');
    }
    similarity(a, b) {
        throw new Error('TODO');
    }
    mostSimilar(word, k) {
        throw new Error('TODO');
    }
}
