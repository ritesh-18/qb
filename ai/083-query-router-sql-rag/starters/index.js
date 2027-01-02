// Write your solution here. Keep exported names and signatures.
export class SqlGuardError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'SqlGuardError';
    }
}
// L1
export function assertSelectOnly(sql) {
    throw new Error('TODO');
}
// L2
export function enforcePolicy(sql, policy) {
    throw new Error('TODO');
}
// L3
export function injectTenantFilter(sql, policy, scope) {
    throw new Error('TODO');
}
