import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { config } from '../config.js';

export const REDIS = Symbol('REDIS'); // commands, cache, sessions, rate limits
export const REDIS_SUB = Symbol('REDIS_SUB'); // dedicated subscriber connection (pub/sub)

@Global()
@Module({
  providers: [
    { provide: REDIS, useFactory: () => new Redis(config.redisUrl, { maxRetriesPerRequest: null }) },
    { provide: REDIS_SUB, useFactory: () => new Redis(config.redisUrl, { maxRetriesPerRequest: null }) },
  ],
  exports: [REDIS, REDIS_SUB],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(REDIS_SUB) private readonly sub: Redis,
  ) {}
  async onApplicationShutdown() {
    await Promise.allSettled([this.redis.quit(), this.sub.quit()]);
  }
}

/** Tiny JSON cache helper on top of Redis. */
export async function cached<T>(redis: Redis, key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = await redis.get(key);
  if (hit) return JSON.parse(hit) as T;
  const value = await load();
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  return value;
}

/** Fixed-window rate limit. Returns seconds to wait, or 0 if allowed. */
export async function rateLimit(redis: Redis, key: string, limit: number, windowSeconds: number): Promise<number> {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const k = `rl:${key}:${window}`;
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, windowSeconds + 1);
  if (n <= limit) return 0;
  return windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);
}
