import { describe, it, expect, vi } from 'vitest';
import { Container, createToken, ResolutionError, CircularDependencyError } from '../src/index';

interface Config { dbUrl: string }
interface Db { url: string; id: number }
interface Repo { db: Db }

const CONFIG = createToken<Config>('Config');
const DB = createToken<Db>('Db');
const REPO = createToken<Repo>('Repo');

describe('L1 · register and resolve', () => {
  it('resolves values and factories, with dependencies resolved through the container', () => {
    const c = new Container();
    c.register(CONFIG, { useValue: { dbUrl: 'postgres://x' } });
    c.register(DB, { useFactory: (k) => ({ url: k.resolve(CONFIG).dbUrl, id: 1 }) });
    expect(c.resolve(DB)).toEqual({ url: 'postgres://x', id: 1 });
  });

  it('factories are singletons by default and are called lazily, once', () => {
    const c = new Container();
    const factory = vi.fn(() => ({ url: 'u', id: Math.random() }));
    c.register(DB, { useFactory: factory });
    expect(factory).not.toHaveBeenCalled();
    expect(c.resolve(DB)).toBe(c.resolve(DB));
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('throws ResolutionError for unknown tokens, naming the token', () => {
    const c = new Container();
    expect(() => c.resolve(DB)).toThrow(ResolutionError);
    expect(() => c.resolve(DB)).toThrow(/No provider for Db/);
    expect(c.has(DB)).toBe(false);
  });

  it('re-registering replaces the provider and drops the cached instance', () => {
    const c = new Container();
    c.register(CONFIG, { useFactory: () => ({ dbUrl: 'old' }) });
    expect(c.resolve(CONFIG).dbUrl).toBe('old');
    c.register(CONFIG, { useValue: { dbUrl: 'new' } });
    expect(c.resolve(CONFIG).dbUrl).toBe('new');
    expect(c.has(CONFIG)).toBe(true);
  });

  it('two tokens with the same name are still different tokens', () => {
    const a = createToken<string>('Name');
    const b = createToken<string>('Name');
    const c = new Container().register(a, { useValue: 'A' }).register(b, { useValue: 'B' });
    expect([c.resolve(a), c.resolve(b)]).toEqual(['A', 'B']);
  });
});

describe('L2 · transient, scoped, child scopes', () => {
  it('transient gives a new instance every time', () => {
    const c = new Container();
    let n = 0;
    c.register(DB, { useFactory: () => ({ url: 'u', id: ++n }), lifetime: 'transient' });
    expect(c.resolve(DB).id).toBe(1);
    expect(c.resolve(DB).id).toBe(2);
  });

  it('scoped gives one instance per scope', () => {
    const root = new Container();
    let n = 0;
    root.register(DB, { useFactory: () => ({ url: 'u', id: ++n }), lifetime: 'scoped' });
    const s1 = root.createScope();
    const s2 = root.createScope();
    expect(s1.resolve(DB)).toBe(s1.resolve(DB));
    expect(s1.resolve(DB)).not.toBe(s2.resolve(DB));
    expect([s1.resolve(DB).id, s2.resolve(DB).id]).toEqual([1, 2]);
  });

  it('singletons are shared between the root and all scopes', () => {
    const root = new Container();
    root.register(DB, { useFactory: () => ({ url: 'u', id: 7 }) });
    const scope = root.createScope();
    expect(scope.resolve(DB)).toBe(root.resolve(DB));
    expect(scope.createScope().resolve(DB)).toBe(root.resolve(DB));
  });

  it('resolving a scoped service from the root is an error', () => {
    const root = new Container();
    root.register(DB, { useFactory: () => ({ url: 'u', id: 1 }), lifetime: 'scoped' });
    expect(() => root.resolve(DB)).toThrow(ResolutionError);
    expect(() => root.resolve(DB)).toThrow(/scope/);
  });

  it('a singleton cannot capture a scoped dependency', () => {
    const root = new Container();
    root.register(DB, { useFactory: () => ({ url: 'u', id: 1 }), lifetime: 'scoped' });
    root.register(REPO, { useFactory: (k) => ({ db: k.resolve(DB) }) }); // singleton
    expect(() => root.createScope().resolve(REPO)).toThrow(/scoped Db/);
  });

  it('a scope can override a provider without affecting the parent', () => {
    const root = new Container();
    root.register(CONFIG, { useValue: { dbUrl: 'prod' } });
    const testScope = root.createScope().register(CONFIG, { useValue: { dbUrl: 'test' } });
    expect(testScope.resolve(CONFIG).dbUrl).toBe('test');
    expect(root.resolve(CONFIG).dbUrl).toBe('prod');
  });
});

describe('L3 · cycles and disposal', () => {
  it('detects a cycle and reports the full path', () => {
    const A = createToken<object>('A');
    const B = createToken<object>('B');
    const C = createToken<object>('C');
    const c = new Container();
    c.register(A, { useFactory: (k) => ({ b: k.resolve(B) }) });
    c.register(B, { useFactory: (k) => ({ c: k.resolve(C) }) });
    c.register(C, { useFactory: (k) => ({ a: k.resolve(A) }) });
    let err: unknown;
    try {
      c.resolve(A);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(CircularDependencyError);
    expect((err as CircularDependencyError).path).toEqual(['A', 'B', 'C', 'A']);
    expect((err as Error).message).toBe('Circular dependency: A -> B -> C -> A');
  });

  it('detects self-dependency, and the container still works after a cycle error', () => {
    const SELF = createToken<object>('Self');
    const c = new Container();
    c.register(SELF, { useFactory: (k) => ({ me: k.resolve(SELF) }) });
    expect(() => c.resolve(SELF)).toThrow(CircularDependencyError);
    c.register(CONFIG, { useValue: { dbUrl: 'ok' } });
    expect(c.resolve(CONFIG).dbUrl).toBe('ok'); // resolution stack was cleaned up
    expect(() => c.resolve(SELF)).toThrow(/Self -> Self/);
  });

  it('a diamond (two paths to the same dependency) is not a cycle', () => {
    const c = new Container();
    const D = createToken<{ x: number }>('D');
    const L = createToken<{ d: { x: number } }>('L');
    const R = createToken<{ d: { x: number } }>('R');
    const TOP = createToken<{ l: unknown; r: unknown }>('Top');
    c.register(D, { useFactory: () => ({ x: 1 }), lifetime: 'transient' });
    c.register(L, { useFactory: (k) => ({ d: k.resolve(D) }) });
    c.register(R, { useFactory: (k) => ({ d: k.resolve(D) }) });
    c.register(TOP, { useFactory: (k) => ({ l: k.resolve(L), r: k.resolve(R) }) });
    expect(() => c.resolve(TOP)).not.toThrow();
    expect(c.resolve(L).d).toEqual({ x: 1 });
  });

  it('dispose runs hooks in reverse creation order (dependents before dependencies)', async () => {
    const order: string[] = [];
    const c = new Container();
    c.register(CONFIG, { useFactory: () => ({ dbUrl: 'u' }), dispose: () => { order.push('config'); } });
    c.register(DB, { useFactory: (k) => ({ url: k.resolve(CONFIG).dbUrl, id: 1 }), dispose: async () => { order.push('db'); } });
    c.register(REPO, { useFactory: (k) => ({ db: k.resolve(DB) }), dispose: () => { order.push('repo'); } });
    c.resolve(REPO);
    await c.dispose();
    expect(order).toEqual(['repo', 'db', 'config']);
  });

  it('disposing the root disposes open scopes first; scopes own their scoped instances', async () => {
    const order: string[] = [];
    const root = new Container();
    root.register(CONFIG, { useFactory: () => ({ dbUrl: 'u' }), dispose: () => { order.push('root:config'); } });
    root.register(DB, { useFactory: () => ({ url: 'u', id: 1 }), lifetime: 'scoped', dispose: (db) => { order.push(`scope:db${db.id}`); } });
    const scope = root.createScope();
    scope.resolve(DB);
    root.resolve(CONFIG);
    await root.dispose();
    expect(order).toEqual(['scope:db1', 'root:config']);
    expect(() => root.resolve(CONFIG)).toThrow(/disposed/);
    expect(() => scope.resolve(DB)).toThrow(/disposed/);
  });

  it('keeps disposing when a hook fails, then reports the errors', async () => {
    const order: string[] = [];
    const c = new Container();
    c.register(CONFIG, { useFactory: () => ({ dbUrl: 'u' }), dispose: () => { order.push('config'); } });
    c.register(DB, { useFactory: () => ({ url: 'u', id: 1 }), dispose: () => { throw new Error('close failed'); } });
    c.resolve(CONFIG);
    c.resolve(DB);
    await expect(c.dispose()).rejects.toBeInstanceOf(AggregateError);
    expect(order).toEqual(['config']);
    await expect(c.dispose()).resolves.toBeUndefined(); // second call is a no-op
  });
});
