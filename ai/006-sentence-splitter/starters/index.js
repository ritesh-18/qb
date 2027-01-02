// Write your solution here. Keep exported names and signatures.
// L2: used when no list is passed to the constructor. Matched case-insensitively.
export const DEFAULT_ABBREVIATIONS = [
    'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'st.', 'vs.', 'e.g.', 'i.e.', 'inc.', 'ltd.', 'co.', 'fig.',
];
export class SentenceSplitter {
    // L2: custom abbreviations
    constructor(opts = {}) {
        throw new Error('TODO');
    }
    // L1 (and the L2 rules)
    split(text) {
        throw new Error('TODO');
    }
    // L3
    splitWithOffsets(text) {
        throw new Error('TODO');
    }
}
// L1: convenience wrapper using the default options
export function splitSentences(text) {
    throw new Error('TODO');
}
