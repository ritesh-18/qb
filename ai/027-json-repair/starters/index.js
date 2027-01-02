// Write your solution here. Keep exported names and signatures.
// ---------- L1 ----------
export function extractJson(text) {
    throw new Error('TODO');
}
export function parseLlmJson(text) {
    throw new Error('TODO');
}
// ---------- L2 ----------
export function repairJson(text) {
    throw new Error('TODO');
}
export function parseLenient(text) {
    throw new Error('TODO');
}
export function validate(value, schema, path = '$') {
    throw new Error('TODO');
}
export const REPAIR_INSTRUCTION = 'Your previous response was not valid. Fix these problems and reply with only the corrected JSON, with no explanation and no code fences.';
export function buildRepairPrompt(previousOutput, issues, schema, maxEchoChars = 2000) {
    throw new Error('TODO');
}
export function checkLlmOutput(text, schema) {
    throw new Error('TODO');
}
