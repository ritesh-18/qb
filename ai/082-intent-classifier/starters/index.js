// Write your solution here. Keep exported names and signatures.
/** The intent name returned when nothing is close enough (L2). */
export const UNKNOWN = 'unknown';
// L1
export function cosine(a, b) {
    throw new Error('TODO');
}
export class IntentClassifier {
    constructor(opts) {
        throw new Error('TODO: implement IntentClassifier');
    }
    // L1
    addExample(intent, text) {
        throw new Error('TODO');
    }
    intents() {
        throw new Error('TODO');
    }
    centroid(intent) {
        throw new Error('TODO');
    }
    classify(text) {
        throw new Error('TODO');
    }
    // L2
    scores(text) {
        throw new Error('TODO');
    }
    // L3
    margin(text) {
        throw new Error('TODO');
    }
    pickUncertain(texts, k) {
        throw new Error('TODO');
    }
}
