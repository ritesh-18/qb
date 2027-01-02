// Write your solution here. Keep exported names and signatures.
// L2
export class QuotaError extends Error {
    tenantId;
    kind;
    constructor(tenantId, kind) {
        super(`tenant ${tenantId} exceeded its ${kind} quota`);
        this.tenantId = tenantId;
        this.kind = kind;
        this.name = 'QuotaError';
    }
}
// L3
export class IsolationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'IsolationError';
    }
}
// L1
export class InMemoryIndex {
    upsert(key, tenantId, vector) {
        throw new Error('TODO');
    }
    remove(key) {
        throw new Error('TODO');
    }
    query(vector, k, filter) {
        throw new Error('TODO');
    }
}
export class TenantStore {
    constructor(opts) {
        throw new Error('TODO: implement TenantStore');
    }
    // L1
    forTenant(tenantId) {
        throw new Error('TODO');
    }
    // L2
    setQuota(tenantId, quota) {
        throw new Error('TODO');
    }
    // L3
    auditLog(tenantId) {
        throw new Error('TODO');
    }
    purgeTenant(tenantId) {
        throw new Error('TODO');
    }
}
