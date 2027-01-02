// Write your solution here. Keep exported names and signatures.
// Given to you: the error types.
export class TemplateError extends Error {
    name = 'TemplateError';
}
export class MissingVariableError extends TemplateError {
    variable;
    name = 'MissingVariableError';
    constructor(variable) {
        super(`missing variable: ${variable}`);
        this.variable = variable;
    }
}
// L1 (blocks and escaping are L2, partials are L3)
export function render(template, vars, opts = {}) {
    throw new Error('TODO');
}
// L3
export function buildPrompt(sections, budget, countTokens, separator = '\n\n') {
    throw new Error('TODO');
}
