import { describe, it, expect } from 'vitest';
import { SessionStore, SessionConflictError, type SessionStoreOptions } from '../src/index';

function setup(opts: Partial<SessionStoreOptions> = {}) {
  let t = 0;
  let n = 0;
  const store = new SessionStore({
    idleTimeoutMs: 1_000,
    now: () => t,
    generateId: () => `s${++n}`,
    ...opts,
  });
  return { store, advance: (ms: number) => void (t += ms) };
}

describe('L1 · create, get, destroy with sliding expiry', () => {
  it('creates a session and reads it back', () => {
    const { store } = setup();
    const s = store.create('user-1', { cart: ['book'] });
    expect(s).toEqual({ id: 's1', userId: 'user-1', data: { cart: ['book'] }, createdAt: 0, lastAccessAt: 0, version: 1 });
    expect(store.get('s1')?.data).toEqual({ cart: ['book'] });
    expect(store.get('nope')).toBeUndefined();
  });

  it('expires after the idle timeout', () => {
    const { store, advance } = setup();
    store.create('u');
    advance(999);
    expect(store.get('s1')).toBeDefined();
    advance(1_000);
    expect(store.get('s1')).toBeUndefined();
  });

  it('each get slides the expiry forward', () => {
    const { store, advance } = setup();
    store.create('u');
    for (let i = 0; i < 5; i++) {
      advance(900);
      expect(store.get('s1')).toBeDefined();
    }
    expect(store.get('s1')!.lastAccessAt).toBe(4_500);
  });

  it('returns copies: changing a returned session does not change the store', () => {
    const { store } = setup();
    const input = { cart: ['a'] };
    store.create('u', input);
    input.cart.push('b');
    store.get('s1')!.data.cart = 'hacked';
    expect(store.get('s1')!.data).toEqual({ cart: ['a'] });
  });

  it('destroy removes a session and reports whether it existed', () => {
    const { store, advance } = setup();
    store.create('u');
    store.create('u');
    expect(store.destroy('s1')).toBe(true);
    expect(store.destroy('s1')).toBe(false);
    expect(store.get('s1')).toBeUndefined();
    advance(1_000);
    expect(store.destroy('s2')).toBe(false); // already expired
  });
});

describe('L2 · absolute timeout and session limits', () => {
  it('absolute timeout ends a session even if it is active', () => {
    const { store, advance } = setup({ absoluteTimeoutMs: 3_000 });
    store.create('u');
    advance(900);
    store.get('s1');
    advance(900);
    store.get('s1');
    advance(900);
    expect(store.get('s1')).toBeDefined(); // t = 2700
    advance(300);
    expect(store.get('s1')).toBeUndefined(); // t = 3000
  });

  it('evicts the oldest session when a user hits the limit', () => {
    const { store, advance } = setup({ maxSessionsPerUser: 2, idleTimeoutMs: 10_000 });
    store.create('u');
    advance(1);
    store.create('u');
    advance(1);
    store.create('other');
    store.create('u'); // s4 evicts s1
    expect(store.get('s1')).toBeUndefined();
    expect(store.listUserSessions('u').map((s) => s.id)).toEqual(['s2', 's4']);
    expect(store.get('s3')).toBeDefined();
  });

  it('expired sessions do not count towards the limit', () => {
    const { store, advance } = setup({ maxSessionsPerUser: 2 });
    store.create('u');
    advance(500);
    store.create('u');
    advance(600); // s1 idle for 1100ms: expired
    store.create('u');
    expect(store.listUserSessions('u').map((s) => s.id)).toEqual(['s2', 's3']);
  });

  it('listUserSessions does not refresh sessions', () => {
    const { store, advance } = setup();
    store.create('u');
    advance(900);
    store.listUserSessions('u');
    advance(100);
    expect(store.get('s1')).toBeUndefined();
  });

  it('destroyAllForUser logs a user out everywhere', () => {
    const { store } = setup();
    store.create('u');
    store.create('u');
    store.create('v');
    expect(store.destroyAllForUser('u')).toBe(2);
    expect(store.listUserSessions('u')).toEqual([]);
    expect(store.get('s3')).toBeDefined();
    expect(store.destroyAllForUser('nobody')).toBe(0);
  });
});

describe('L3 · fixation protection and concurrent updates', () => {
  it('regenerate issues a new id and kills the old one', () => {
    const { store, advance } = setup();
    store.create('u', { theme: 'dark' });
    advance(100);
    const fresh = store.regenerate('s1')!;
    expect(fresh.id).toBe('s2');
    expect(fresh).toMatchObject({ userId: 'u', data: { theme: 'dark' }, createdAt: 0, lastAccessAt: 100 });
    expect(store.get('s1')).toBeUndefined();
    expect(store.get('s2')).toBeDefined();
    expect(store.listUserSessions('u').map((s) => s.id)).toEqual(['s2']);
    expect(store.regenerate('s1')).toBeUndefined();
  });

  it('regenerate does not extend the absolute timeout', () => {
    const { store, advance } = setup({ absoluteTimeoutMs: 2_000 });
    store.create('u');
    advance(900);
    store.regenerate('s1');
    advance(900);
    store.regenerate('s2');
    advance(200);
    expect(store.get('s3')).toBeUndefined();
  });

  it('update applies a patch and bumps the version', () => {
    const { store } = setup();
    store.create('u', { a: 1, b: 2 });
    const s = store.update('s1', { a: 10, b: undefined, c: 3 }, 1);
    expect(s.version).toBe(2);
    expect(s.data).toEqual({ a: 10, c: 3 });
  });

  it('merges concurrent updates to different keys', () => {
    const { store } = setup();
    store.create('u', { cart: [], theme: 'light' });
    // Two browser tabs both read version 1.
    store.update('s1', { cart: ['phone'] }, 1);
    const s = store.update('s1', { theme: 'dark' }, 1);
    expect(s.data).toEqual({ cart: ['phone'], theme: 'dark' });
    expect(s.version).toBe(3);
  });

  it('rejects a stale update to a key that changed since', () => {
    const { store } = setup();
    store.create('u', { cart: [] });
    store.update('s1', { cart: ['phone'] }, 1);
    let err: unknown;
    try {
      store.update('s1', { cart: ['laptop'], note: 'x' }, 1);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(SessionConflictError);
    expect((err as SessionConflictError).keys).toEqual(['cart']);
    expect(store.get('s1')!.data).toEqual({ cart: ['phone'] }); // nothing from the failed patch applied
    expect(store.update('s1', { cart: ['phone', 'laptop'] }, 2).data.cart).toEqual(['phone', 'laptop']);
  });

  it('update validates the session and the version', () => {
    const { store } = setup();
    store.create('u');
    expect(() => store.update('missing', { a: 1 }, 1)).toThrow(/not found/);
    expect(() => store.update('s1', { a: 1 }, 5)).toThrow(RangeError);
    expect(() => store.update('s1', { a: 1 }, 0)).toThrow(RangeError);
  });
});
