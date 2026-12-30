import { cacheKey } from './cache-keys';
import type { Clock } from './clock';
import { isNotFound } from './errors';
import type { User, UserRepository, UserSettings } from './repository';
import { TtlCache } from './ttl-cache';

export interface UserServiceOptions {
  clock: Clock;
  /** How long a found user stays cached, in seconds. */
  ttlSeconds?: number;
  /** How long "this user does not exist" stays cached, in seconds. */
  negativeTtlSeconds?: number;
}

/**
 * Cache-aside in front of UserRepository:
 * - reads check the cache, then load and fill it,
 * - writes go to the repository, then invalidate the cache,
 * - concurrent misses for the same key share one load (single flight).
 */
export class CachedUserService {
  private readonly users: TtlCache<User | null>;
  private readonly settings: TtlCache<UserSettings | null>;
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly negativeTtlSeconds: number;

  constructor(private readonly repo: UserRepository, options: UserServiceOptions) {
    const ttlSeconds = options.ttlSeconds ?? 300;
    this.negativeTtlSeconds = options.negativeTtlSeconds ?? 30;
    this.users = new TtlCache({ ttlSeconds, clock: options.clock });
    this.settings = new TtlCache({ ttlSeconds, clock: options.clock });
  }

  /** Returns the user, or null if they don't exist. Throws on database errors. */
  async getUser(id: string): Promise<User | null> {
    const key = cacheKey('user', id);
    const cached = this.users.get(key);
    if (cached !== undefined) return cached;

    return this.singleFlight(key, async () => {
      try {
        const user = await this.repo.getUser(id);
        this.users.set(key, user);
        return user;
      } catch (err) {
        if (isNotFound(err)) {
          this.users.set(key, null, this.negativeTtlSeconds);
          return null;
        }
        throw err;
      }
    });
  }

  async updateUser(id: string, patch: Partial<Omit<User, 'id'>>): Promise<User> {
    const updated = await this.repo.updateUser(id, patch);
    this.users.delete(cacheKey('user', id));
    return updated;
  }

  async getSettings(tenant: string, userId: string): Promise<UserSettings | null> {
    const key = cacheKey('settings', tenant, userId);
    const cached = this.settings.get(key);
    if (cached !== undefined) return cached;

    return this.singleFlight(key, async () => {
      try {
        const settings = await this.repo.getSettings(tenant, userId);
        this.settings.set(key, settings);
        return settings;
      } catch (err) {
        if (isNotFound(err)) {
          this.settings.set(key, null, this.negativeTtlSeconds);
          return null;
        }
        throw err;
      }
    });
  }

  /** Concurrent callers for the same key share one promise until it settles. */
  private singleFlight<T>(key: string, load: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing as Promise<T>;

    const promise = load().finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, promise);
    return promise;
  }
}
