export type SearchHit = { id: string; text: string; score: number };
export type IndexHit = { key: string; tenantId: string; score: number };

export interface VectorIndex {
  upsert(key: string, tenantId: string, vector: number[]): void;
  remove(key: string): void;
  query(vector: number[], k: number, filter: { tenantId: string }): IndexHit[];
}

export type Quota = { maxDocs: number; maxQueriesPerMinute: number };

export type AuditAction = 'upsert' | 'delete' | 'search' | 'purge' | 'quota_denied' | 'leak_blocked';
export type AuditEvent = { at: number; tenantId: string; action: AuditAction; detail?: string };

export class QuotaError extends Error {
  constructor(readonly tenantId: string, readonly kind: 'docs' | 'queries') {
    super(`tenant ${tenantId} exceeded its ${kind} quota`);
    this.name = 'QuotaError';
  }
}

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

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * (b[i] ?? 0);
    na += a[i]! * a[i]!;
    nb += (b[i] ?? 0) * (b[i] ?? 0);
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

export class InMemoryIndex implements VectorIndex {
  private readonly items = new Map<string, { tenantId: string; vector: number[] }>();

  upsert(key: string, tenantId: string, vector: number[]): void {
    this.items.set(key, { tenantId, vector });
  }

  remove(key: string): void {
    this.items.delete(key);
  }

  query(vector: number[], k: number, filter: { tenantId: string }): IndexHit[] {
    const hits: IndexHit[] = [];
    // Filter BEFORE ranking: post-filtering a global top-k can return fewer than k results for small tenants.
    for (const [key, item] of this.items) {
      if (item.tenantId === filter.tenantId) hits.push({ key, tenantId: item.tenantId, score: cosine(vector, item.vector) });
    }
    return hits.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).slice(0, k);
  }
}

const TENANT_RE = /^[a-z0-9-]{1,64}$/;
const MINUTE = 60_000;

export class TenantStore {
  private readonly embed: (text: string) => number[];
  private readonly now: () => number;
  private readonly index: VectorIndex;
  private readonly defaultQuota: Quota;
  private readonly quotas = new Map<string, Partial<Quota>>();
  private readonly docs = new Map<string, Map<string, string>>(); // tenant -> id -> text
  private readonly queryLog = new Map<string, number[]>(); // tenant -> query timestamps
  private readonly audit: AuditEvent[] = [];

  constructor(opts: {
    embed: (text: string) => number[];
    now?: () => number;
    index?: VectorIndex;
    defaultQuota?: Partial<Quota>;
  }) {
    this.embed = opts.embed;
    this.now = opts.now ?? Date.now;
    this.index = opts.index ?? new InMemoryIndex();
    this.defaultQuota = { maxDocs: Infinity, maxQueriesPerMinute: Infinity, ...opts.defaultQuota };
  }

  forTenant(tenantId: string): TenantHandle {
    this.checkTenant(tenantId);
    // The tenant id is fixed when the handle is made: callers can't pass another tenant's id per call.
    return {
      tenantId,
      upsert: (id, text) => this.upsert(tenantId, id, text),
      get: (id) => {
        const text = this.docs.get(tenantId)?.get(id);
        return text === undefined ? undefined : { id, text };
      },
      delete: (id) => this.remove(tenantId, id),
      search: (q, k) => this.search(tenantId, q, k),
      count: () => this.docs.get(tenantId)?.size ?? 0,
    };
  }

  setQuota(tenantId: string, quota: Partial<Quota>): void {
    this.checkTenant(tenantId);
    this.quotas.set(tenantId, { ...this.quotas.get(tenantId), ...quota });
  }

  auditLog(tenantId?: string): AuditEvent[] {
    return this.audit.filter((e) => tenantId === undefined || e.tenantId === tenantId).map((e) => ({ ...e }));
  }

  purgeTenant(tenantId: string): number {
    this.checkTenant(tenantId);
    const mine = this.docs.get(tenantId);
    const n = mine?.size ?? 0;
    for (const id of mine?.keys() ?? []) this.index.remove(this.key(tenantId, id));
    this.docs.delete(tenantId);
    this.queryLog.delete(tenantId);
    this.log(tenantId, 'purge', String(n));
    return n;
  }

  // ---------- internals ----------

  private checkTenant(tenantId: string) {
    if (!TENANT_RE.test(tenantId)) throw new Error(`invalid tenant id: ${JSON.stringify(tenantId)}`);
  }

  /** "/" can't appear in a tenant id, so "a" + "b/c" and "a/b" + "c" can never collide. */
  private key(tenantId: string, id: string) {
    return `${tenantId}/${id}`;
  }

  private quota(tenantId: string): Quota {
    return { ...this.defaultQuota, ...this.quotas.get(tenantId) };
  }

  private log(tenantId: string, action: AuditAction, detail?: string) {
    this.audit.push(detail === undefined ? { at: this.now(), tenantId, action } : { at: this.now(), tenantId, action, detail });
  }

  private upsert(tenantId: string, id: string, text: string) {
    const mine = this.docs.get(tenantId) ?? new Map<string, string>();
    if (!mine.has(id) && mine.size >= this.quota(tenantId).maxDocs) {
      this.log(tenantId, 'quota_denied', 'docs');
      throw new QuotaError(tenantId, 'docs');
    }
    this.index.upsert(this.key(tenantId, id), tenantId, this.embed(text));
    mine.set(id, text);
    this.docs.set(tenantId, mine);
    this.log(tenantId, 'upsert', id);
  }

  private remove(tenantId: string, id: string): boolean {
    const mine = this.docs.get(tenantId);
    if (!mine?.has(id)) return false;
    mine.delete(id);
    this.index.remove(this.key(tenantId, id));
    this.log(tenantId, 'delete', id);
    return true;
  }

  private search(tenantId: string, query: string, k: number): SearchHit[] {
    if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
    // Sliding one-minute window of query timestamps.
    const t = this.now();
    const recent = (this.queryLog.get(tenantId) ?? []).filter((ts) => ts > t - MINUTE);
    if (recent.length >= this.quota(tenantId).maxQueriesPerMinute) {
      this.queryLog.set(tenantId, recent);
      this.log(tenantId, 'quota_denied', 'queries');
      throw new QuotaError(tenantId, 'queries');
    }
    recent.push(t);
    this.queryLog.set(tenantId, recent);

    const hits = this.index.query(this.embed(query), k, { tenantId });
    const mine = this.docs.get(tenantId);
    const prefix = `${tenantId}/`;
    const out: SearchHit[] = [];
    for (const h of hits) {
      // Defence in depth: never trust the index filter alone.
      const id = h.key.startsWith(prefix) ? h.key.slice(prefix.length) : undefined;
      const text = id === undefined ? undefined : mine?.get(id);
      if (h.tenantId !== tenantId || id === undefined || text === undefined) {
        this.log(tenantId, 'leak_blocked', h.key);
        throw new IsolationError(`index returned a result outside tenant ${tenantId}`);
      }
      out.push({ id, text, score: h.score });
    }
    this.log(tenantId, 'search', out.map((h) => h.id).join(','));
    return out;
  }
}
