// Write your solution here. Keep exported names and signatures.
// ---------- L1 ----------
export function formatPath(path) {
    throw new Error('TODO');
}
export function validate(value, schema) {
    throw new Error('TODO');
}
// ---------- L2 ----------
export function parse(value, schema, options = {}) {
    throw new Error('TODO');
}
// ---------- L3 ----------
export function formatErrors(errors) {
    throw new Error('TODO');
}
export const FEEDBACK_HEADER = 'Your reply did not match the required JSON schema. Problems:';
export const FEEDBACK_FOOTER = 'Reply again with only the corrected JSON.';
export class StructuredOutputError extends Error {
    attempts;
    errors;
    lastOutput;
    constructor(attempts, errors, lastOutput) {
        super(`no valid output after ${attempts} attempts`);
        this.attempts = attempts;
        this.errors = errors;
        this.lastOutput = lastOutput;
        this.name = 'StructuredOutputError';
    }
}
export async function generateStructured(opts) {
    throw new Error('TODO');
}
