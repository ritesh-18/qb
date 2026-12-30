import { beforeEach, describe, expect, it } from 'vitest';
import { CachedUserService, ManualClock, TransientError, UserRepository, cacheKey } from '../src/index';

describe('checks: cache service', () => {
  let clock: ManualClock;
  let repo: UserRepository;
  let service: CachedUserService;

  beforeEach(() => {
    clock = new ManualClock(1_700_000_000_000);
    repo = new UserRepository();
    repo.seedUser({ id: 'u1', name: 'Asha', email: 'asha@example.com' });
    service = new CachedUserService(repo, { clock, ttlSeconds: 300, negativeTtlSeconds: 30 });
  });

  it('does not mix up settings of different tenants whose ids join to the same string', async () => {
    repo.seedSettings('acme-eu', '7', { theme: 'dark', locale: 'de-DE' });
    repo.seedSettings('acme', 'eu-7', { theme: 'light', locale: 'en-GB' });
    expect(await service.getSettings('acme-eu', '7')).toEqual({ theme: 'dark', locale: 'de-DE' });
    expect(await service.getSettings('acme', 'eu-7')).toEqual({ theme: 'light', locale: 'en-GB' });
  });

  it('builds distinct keys when parts contain the separator', () => {
    expect(cacheKey('a-b', 'c')).not.toBe(cacheKey('a', 'b-c'));
    expect(cacheKey('a', '')).not.toBe(cacheKey('a'));
  });

  it('recovers on the next call after a database blip', async () => {
    repo.failNext(1);
    await expect(service.getUser('u1')).rejects.toBeInstanceOf(TransientError);
    expect((await service.getUser('u1'))?.name).toBe('Asha');
    expect(repo.calls).toBe(2);
  });

  it('recovers settings reads after a database blip', async () => {
    repo.seedSettings('acme', 'u1', { theme: 'dark', locale: 'en-IN' });
    repo.failNext(1);
    await expect(service.getSettings('acme', 'u1')).rejects.toBeInstanceOf(TransientError);
    expect(await service.getSettings('acme', 'u1')).toEqual({ theme: 'dark', locale: 'en-IN' });
  });

  it('looks a missing user up again once the negative ttl has passed', async () => {
    expect(await service.getUser('u9')).toBeNull();
    repo.seedUser({ id: 'u9', name: 'Ravi', email: 'ravi@example.com' });
    clock.advance(10_000);
    expect(await service.getUser('u9')).toBeNull();
    clock.advance(25_000);
    expect((await service.getUser('u9'))?.name).toBe('Ravi');
  });
});
