import { describe, it, expect, beforeEach } from 'vitest';
import { TenantStore, InMemoryIndex, QuotaError, IsolationError, type VectorIndex, type IndexHit } from '../src/index';

// Toy embedder: counts of the letters a, b, c.
const embed = (text: string) => ['a', 'b', 'c'].map((ch) => text.split(ch).length - 1);

let t: number;
const now = () => t;
beforeEach(() => { t = 0; });

describe('L1 · tenant-scoped store', () => {
  it('each tenant only sees its own documents', () => {
    const s = new TenantStore({ embed, now });
    s.forTenant('acme').upsert('d1', 'aaa');
    s.forTenant('globex').upsert('d2', 'aab');
    expect(s.forTenant('acme').search('a', 10).map((h) => h.id)).toEqual(['d1']);
    expect(s.forTenant('globex').search('a', 10).map((h) => h.id)).toEqual(['d2']);
  });

  it('the same document id in two tenants are two separate documents', () => {
    const s = new TenantStore({ embed, now });
    s.forTenant('acme').upsert('readme', 'aaa');
    s.forTenant('globex').upsert('readme', 'bbb');
    expect(s.forTenant('acme').get('readme')).toEqual({ id: 'readme', text: 'aaa' });
    expect(s.forTenant('globex').get('readme')).toEqual({ id: 'readme', text: 'bbb' });
    expect(s.forTenant('acme').delete('readme')).toBe(true);
    expect(s.forTenant('globex').get('readme')?.text).toBe('bbb');
  });

  it('search ranks by cosine and returns the top k', () => {
    const s = new TenantStore({ embed, now });
    const h = s.forTenant('acme');
    h.upsert('x', 'aaaa');
    h.upsert('y', 'ab');
    h.upsert('z', 'cc');
    const hits = h.search('a', 2);
    expect(hits.map((x) => x.id)).toEqual(['x', 'y']);
    expect(hits[0]!.score).toBeCloseTo(1);
    expect(hits[0]!.text).toBe('aaaa');
  });

  it('upsert replaces, delete removes, count reflects both', () => {
    const h = new TenantStore({ embed, now }).forTenant('acme');
    h.upsert('x', 'aaa');
    h.upsert('x', 'ccc');
    expect(h.count()).toBe(1);
    expect(h.search('c', 1)[0]!.text).toBe('ccc');
    expect(h.delete('x')).toBe(true);
    expect(h.delete('x')).toBe(false);
    expect(h.count()).toBe(0);
    expect(h.search('c', 5)).toEqual([]);
  });

  it('rejects invalid tenant ids and a bad k', () => {
    const s = new TenantStore({ embed, now });
    expect(() => s.forTenant('')).toThrow(/tenant/);
    expect(() => s.forTenant('a/b')).toThrow(/tenant/);
    expect(() => s.forTenant('ACME')).toThrow(/tenant/);
    expect(() => s.forTenant('acme').search('a', 0)).toThrow(RangeError);
  });

  it('InMemoryIndex filters by tenant before taking the top k', () => {
    const idx = new InMemoryIndex();
    for (let i = 0; i < 5; i++) idx.upsert(`big/${i}`, 'big', [1, 0, 0]);
    idx.upsert('small/1', 'small', [0, 1, 0]);
    expect(idx.query([1, 0, 0], 3, { tenantId: 'small' }).map((h) => h.key)).toEqual(['small/1']);
  });
});

describe('L2 · per-tenant quotas', () => {
  it('maxDocs limits new documents but allows updates', () => {
    const s = new TenantStore({ embed, now, defaultQuota: { maxDocs: 2 } });
    const h = s.forTenant('acme');
    h.upsert('a', 'a');
    h.upsert('b', 'b');
    h.upsert('a', 'aa'); // update: fine
    expect(() => h.upsert('c', 'c')).toThrow(QuotaError);
    try { h.upsert('c', 'c'); } catch (e) { expect((e as QuotaError).kind).toBe('docs'); }
    h.delete('a');
    expect(() => h.upsert('c', 'c')).not.toThrow();
  });

  it('queries per minute use a sliding one-minute window', () => {
    const s = new TenantStore({ embed, now, defaultQuota: { maxQueriesPerMinute: 2 } });
    const h = s.forTenant('acme');
    h.search('a', 1);
    t = 30_000;
    h.search('a', 1);
    t = 59_999;
    expect(() => h.search('a', 1)).toThrow(QuotaError);
    t = 60_000; // the query at t=0 has left the window
    expect(h.search('a', 1)).toEqual([]);
    expect(() => h.search('a', 1)).toThrow(/queries/);
  });

  it('one noisy tenant does not use up another tenant\'s quota', () => {
    const s = new TenantStore({ embed, now, defaultQuota: { maxQueriesPerMinute: 1 } });
    s.forTenant('noisy').search('a', 1);
    expect(() => s.forTenant('noisy').search('a', 1)).toThrow(QuotaError);
    expect(s.forTenant('quiet').search('a', 1)).toEqual([]);
  });

  it('setQuota overrides the default for one tenant', () => {
    const s = new TenantStore({ embed, now, defaultQuota: { maxDocs: 1 } });
    s.setQuota('enterprise', { maxDocs: 3 });
    const e = s.forTenant('enterprise');
    e.upsert('1', 'a'); e.upsert('2', 'b'); e.upsert('3', 'c');
    expect(e.count()).toBe(3);
    const f = s.forTenant('free');
    f.upsert('1', 'a');
    expect(() => f.upsert('2', 'b')).toThrow(QuotaError);
  });
});

describe('L3 · leak protection and audit', () => {
  /** An index whose tenant filter is broken: it ignores the filter completely. */
  class LeakyIndex implements VectorIndex {
    private inner = new InMemoryIndex();
    private tenants = new Map<string, string>();
    upsert(key: string, tenantId: string, v: number[]) { this.tenants.set(key, tenantId); this.inner.upsert(key, 'all', v); }
    remove(key: string) { this.inner.remove(key); }
    query(v: number[], k: number): IndexHit[] {
      return this.inner.query(v, k, { tenantId: 'all' }).map((h) => ({ ...h, tenantId: this.tenants.get(h.key)! }));
    }
  }

  it('a broken index filter is caught: no other tenant\'s data is returned', () => {
    const s = new TenantStore({ embed, now, index: new LeakyIndex() });
    s.forTenant('acme').upsert('secret', 'aaaa');
    s.forTenant('globex').upsert('mine', 'bbbb');
    expect(() => s.forTenant('globex').search('a', 5)).toThrow(IsolationError);
    expect(s.auditLog('globex').at(-1)).toMatchObject({ tenantId: 'globex', action: 'leak_blocked', detail: 'acme/secret' });
  });

  it('records every operation in the audit log with time and tenant', () => {
    const s = new TenantStore({ embed, now });
    const h = s.forTenant('acme');
    t = 5; h.upsert('d1', 'aa');
    t = 6; h.search('a', 3);
    t = 7; h.delete('d1');
    expect(s.auditLog('acme')).toEqual([
      { at: 5, tenantId: 'acme', action: 'upsert', detail: 'd1' },
      { at: 6, tenantId: 'acme', action: 'search', detail: 'd1' },
      { at: 7, tenantId: 'acme', action: 'delete', detail: 'd1' },
    ]);
  });

  it('auditLog filters by tenant and quota denials are audited', () => {
    const s = new TenantStore({ embed, now, defaultQuota: { maxDocs: 0 } });
    expect(() => s.forTenant('acme').upsert('x', 'a')).toThrow(QuotaError);
    s.setQuota('globex', { maxDocs: 5 });
    s.forTenant('globex').upsert('y', 'b');
    expect(s.auditLog('acme').map((e) => e.action)).toEqual(['quota_denied']);
    expect(s.auditLog().map((e) => e.tenantId)).toEqual(['acme', 'globex']);
  });

  it('auditLog returns copies, so callers cannot edit history', () => {
    const s = new TenantStore({ embed, now });
    s.forTenant('acme').upsert('x', 'a');
    s.auditLog()[0]!.tenantId = 'evil';
    expect(s.auditLog()[0]!.tenantId).toBe('acme');
  });

  it('purgeTenant removes every document of one tenant only', () => {
    const idx = new InMemoryIndex();
    const s = new TenantStore({ embed, now, index: idx });
    s.forTenant('acme').upsert('1', 'a');
    s.forTenant('acme').upsert('2', 'b');
    s.forTenant('globex').upsert('1', 'a');
    expect(s.purgeTenant('acme')).toBe(2);
    expect(s.forTenant('acme').count()).toBe(0);
    expect(idx.query([1, 0, 0], 10, { tenantId: 'acme' })).toEqual([]);
    expect(s.forTenant('globex').count()).toBe(1);
    expect(s.auditLog('acme').at(-1)).toMatchObject({ action: 'purge', detail: '2' });
  });
});
