import { beforeEach, describe, expect, it } from 'vitest';
import { CachedUserService, ManualClock, TransientError, TtlCache, UserRepository, cacheKey } from '../src/index';

const SECOND = 1000;

describe('ttl cache', () => {
  let clock: ManualClock;

  beforeEach(() => {
    clock = new ManualClock(1_700_000_000_000);
  });

  it('returns a value until its ttl has passed', () => {
    const cache = new TtlCache<string>({ ttlSeconds: 60, clock });
    cache.set('k', 'v');
    clock.advance(59 * SECOND);
    expect(cache.get('k')).toBe('v');
  });

  it('forgets a value once its ttl has passed', () => {
    const cache = new TtlCache<string>({ ttlSeconds: 60, clock });
    cache.set('k', 'v');
    clock.advance(61 * SECOND);
    expect(cache.get('k')).toBeUndefined();
  });

  it('drops the oldest entry when full', () => {
    const cache = new TtlCache<number>({ ttlSeconds: 60, clock, maxEntries: 2 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([undefined, 2, 3]);
  });

  it('treats a stored null as a hit', () => {
    const cache = new TtlCache<string | null>({ ttlSeconds: 60, clock });
    cache.set('k', null);
    expect(cache.get('k')).toBeNull();
  });
});

describe('users', () => {
  let clock: ManualClock;
  let repo: UserRepository;
  let service: CachedUserService;

  beforeEach(() => {
    clock = new ManualClock(1_700_000_000_000);
    repo = new UserRepository();
    repo.seedUser({ id: 'u1', name: 'Asha', email: 'asha@example.com' });
    service = new CachedUserService(repo, { clock, ttlSeconds: 300, negativeTtlSeconds: 30 });
  });

  it('serves a second read from the cache', async () => {
    await service.getUser('u1');
    const user = await service.getUser('u1');
    expect(user?.name).toBe('Asha');
    expect(repo.calls).toBe(1);
  });

  it('still serves from the cache two minutes later', async () => {
    await service.getUser('u1');
    clock.advance(120 * SECOND);
    await service.getUser('u1');
    expect(repo.calls).toBe(1);
  });

  it('loads again after the ttl', async () => {
    await service.getUser('u1');
    clock.advance(301 * SECOND);
    await service.getUser('u1');
    expect(repo.calls).toBe(2);
  });

  it('shares one load between concurrent reads', async () => {
    const results = await Promise.all([service.getUser('u1'), service.getUser('u1'), service.getUser('u1')]);
    expect(results.map((u) => u?.name)).toEqual(['Asha', 'Asha', 'Asha']);
    expect(repo.calls).toBe(1);
  });

  it('shows an update on the next read', async () => {
    await service.getUser('u1');
    await service.updateUser('u1', { name: 'Asha K' });
    expect((await service.getUser('u1'))?.name).toBe('Asha K');
  });

  it('returns null for a user that does not exist', async () => {
    expect(await service.getUser('ghost')).toBeNull();
  });

  it('remembers for a while that a user does not exist', async () => {
    await service.getUser('ghost');
    await service.getUser('ghost');
    await service.getUser('ghost');
    expect(repo.calls).toBe(1);
  });

  it('reports a database blip as an error, not as a missing user', async () => {
    repo.failNext(1);
    await expect(service.getUser('u1')).rejects.toBeInstanceOf(TransientError);
  });
});

describe('settings', () => {
  let repo: UserRepository;
  let service: CachedUserService;

  beforeEach(() => {
    repo = new UserRepository();
    repo.seedSettings('acme', 'u1', { theme: 'dark', locale: 'en-IN' });
    service = new CachedUserService(repo, { clock: new ManualClock(0) });
  });

  it('caches settings per tenant and user', async () => {
    await service.getSettings('acme', 'u1');
    const settings = await service.getSettings('acme', 'u1');
    expect(settings).toEqual({ theme: 'dark', locale: 'en-IN' });
    expect(repo.calls).toBe(1);
  });

  it('returns null for a user with no settings', async () => {
    expect(await service.getSettings('acme', 'u2')).toBeNull();
  });
});

describe('cache keys', () => {
  it('gives equal keys for equal parts and different keys for different parts', () => {
    expect(cacheKey('user', 'u1')).toBe(cacheKey('user', 'u1'));
    expect(cacheKey('user', 'u1')).not.toBe(cacheKey('user', 'u2'));
  });
});
