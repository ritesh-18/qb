// Write your solution here. Keep exported names and signatures.
// L1
export function buildJudgePrompt(rubric, c) {
    throw new Error('TODO');
}
export function parseScore(text, scale) {
    throw new Error('TODO');
}
export async function runJudge(llm, rubric, cases, opts = {}) {
    throw new Error('TODO');
}
// L2
export function buildPairwisePrompt(input, first, second) {
    throw new Error('TODO');
}
export function parseVerdict(text) {
    throw new Error('TODO');
}
export async function comparePair(llm, c) {
    throw new Error('TODO');
}
export function summarizePairs(results) {
    throw new Error('TODO');
}
// L3
export function cohensKappa(a, b) {
    throw new Error('TODO');
}
export function agreement(judge, human) {
    throw new Error('TODO');
}
