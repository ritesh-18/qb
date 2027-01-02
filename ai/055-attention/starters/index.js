// Write your solution here. Keep exported names and signatures.
// L1
export function matmul(a, b) {
    throw new Error('TODO');
}
// L1
export function transpose(a) {
    throw new Error('TODO');
}
// L1: row-wise stable softmax; an all -Infinity row becomes all zeros
export function softmaxRows(m) {
    throw new Error('TODO');
}
// L1 (opts.mask and opts.causal: L2)
export function attention(Q, K, V, opts = {}) {
    throw new Error('TODO');
}
// L2
export function causalMask(nq, nk = nq) {
    throw new Error('TODO');
}
// L3
export function splitHeads(m, numHeads) {
    throw new Error('TODO');
}
// L3
export function concatHeads(heads) {
    throw new Error('TODO');
}
// L3
export function multiHeadAttention(X, w, numHeads, opts = {}) {
    throw new Error('TODO');
}
