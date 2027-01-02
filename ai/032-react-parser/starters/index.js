// Write your solution here. Keep exported names and signatures.
export class ReActParseError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ReActParseError';
    }
}
// L1 (strict format) and L2 (robust to variants): one function.
export function parseReAct(text) {
    throw new Error('TODO');
}
export class MaxStepsError extends Error {
    steps;
    constructor(steps) {
        super(`Agent did not finish within ${steps.length} steps`);
        this.steps = steps;
        this.name = 'MaxStepsError';
    }
}
export const PARSE_ERROR_OBSERVATION = 'Error: could not parse your output. Reply with "Action:" and "Action Input:", or with "Final Answer:".';
// L3
export function truncateObservation(obs, max) {
    throw new Error('TODO');
}
// L3
export function renderScratchpad(steps) {
    throw new Error('TODO');
}
// L3
export async function runReAct(opts) {
    throw new Error('TODO');
}
