// Write your solution here. Keep exported names and signatures.
export const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'is', 'are',
    'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'as', 'i', 'you', 'we', 'they',
    'he', 'she', 'our', 'your', 'their', 'not', 'no', 'do', 'does', 'did', 'has', 'have', 'had', 'will', 'can',
    'may', 'if', 'then', 'so', 'than', 'also',
]);
// L1
export function splitSentences(text) {
    throw new Error('TODO');
}
export function contentWords(text) {
    throw new Error('TODO');
}
export function sentenceSupport(sentence, sources) {
    throw new Error('TODO');
}
export function checkGrounding(answer, sources, opts) {
    throw new Error('TODO');
}
// L2
export function extractNumbers(text) {
    throw new Error('TODO');
}
// L3
export function extractEntities(text) {
    throw new Error('TODO');
}
