// Write your solution here. Keep exported names and signatures.
export const REFUSAL = "I don't know based on the provided sources.";
// L1
export function buildPrompt(question, chunks) {
    throw new Error('TODO');
}
// L2
export function parseCitations(answer, chunks) {
    throw new Error('TODO');
}
export class RagPipeline {
    constructor(opts) {
        throw new Error('TODO: implement RagPipeline');
    }
    // L1, extended in L2 (citations) and L3 (refusal)
    async answer(question) {
        throw new Error('TODO');
    }
    // L3
    async answerJSON(question) {
        throw new Error('TODO');
    }
}
