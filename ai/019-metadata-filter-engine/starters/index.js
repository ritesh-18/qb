// Write your solution here. Keep exported names and signatures.
// Given to you: throw this for every invalid filter.
export class FilterError extends Error {
    name = 'FilterError';
}
// L1
export function evaluate(filter, meta) {
    throw new Error('TODO');
}
// L2
export function compile(filter, schema) {
    throw new Error('TODO');
}
// L3
export function toSql(filter, schema, opts = {}) {
    throw new Error('TODO');
}
