// Write your solution here. Keep exported names and signatures.

export type SearchHit = { id: string; text: string; score: number };
export type IndexHit = { key: string; tenantId: string; score: number };

/** The vector index behind the store. Tests may inject a buggy one (L3). */
export interface VectorIndex {
  upsert(key: string, tenantId: string, vector: number[]): void;
  remove(key: string): void;
  query(vector: number[], k: number, filter: { tenantId: string }): IndexHit[];
}

export type Quota = { maxDocs: number; maxQueriesPerMinute: number };

export type AuditAction = 'upsert' | 'delete' | 'search' | 'purge' | 'quota_denied' | 'leak_blocked';
export type AuditEvent = { at: number; tenantId: string; action: AuditAction; detail?: string };

// L2
export class QuotaError extends Error {
  constructor(readonly tenantId: string, readonly kind: 'docs' | 'queries') {
    super(`tenant ${tenantId} exceeded its ${kind} quota`);
    this.name = 'QuotaError';
  }
}

// L3
export class IsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IsolationError';
  }
}

export interface TenantHandle {
  readonly tenantId: string;
  upsert(id: string, text: string): void;
  get(id: string): { id: string; text: string } | undefined;
  delete(id: string): boolean;
  search(query: string, k: number): SearchHit[];
  count(): number;
}

// L1
export class InMemoryIndex implements VectorIndex {
  upsert(key: string, tenantId: string, vector: number[]): void {
    throw new Error('TODO');
  }

  remove(key: string): void {
    throw new Error('TODO');
  }

  query(vector: number[], k: number, filter: { tenantId: string }): IndexHit[] {
    throw new Error('TODO');
  }
}

export class TenantStore {
  constructor(opts: {
    embed: (text: string) => number[];
    now?: () => number;
    index?: VectorIndex;
    defaultQuota?: Partial<Quota>; // L2
  }) {
    throw new Error('TODO: implement TenantStore');
  }

  // L1
  forTenant(tenantId: string): TenantHandle {
    throw new Error('TODO');
  }

  // L2
  setQuota(tenantId: string, quota: Partial<Quota>): void {
    throw new Error('TODO');
  }

  // L3
  auditLog(tenantId?: string): AuditEvent[] {
    throw new Error('TODO');
  }

  purgeTenant(tenantId: string): number {
    throw new Error('TODO');
  }
}
