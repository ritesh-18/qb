import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import { config } from '../config.js';
import { REDIS } from '../redis/redis.module.js';

export const COOKIE = 'qb_sid';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Sessions live in Redis: sess:<sha256(token)> -> userId, with a sliding TTL.
 * usess:<userId> holds a user's session hashes so all of them can be revoked at once
 * (password change, account disabled). Only hashes are stored, never raw tokens.
 */
@Injectable()
export class SessionsService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  private ttl = config.sessionDays * 86_400;

  async create(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const h = sha(token);
    await this.redis.multi().set(`sess:${h}`, userId, 'EX', this.ttl).sadd(`usess:${userId}`, h).expire(`usess:${userId}`, this.ttl).exec();
    return token;
  }

  /** Returns the userId and slides the expiry. */
  async resolve(token: string): Promise<string | null> {
    const h = sha(token);
    const userId = await this.redis.get(`sess:${h}`);
    if (userId) await this.redis.expire(`sess:${h}`, this.ttl);
    return userId;
  }

  async destroy(token: string) {
    const h = sha(token);
    const userId = await this.redis.get(`sess:${h}`);
    await this.redis.del(`sess:${h}`);
    if (userId) await this.redis.srem(`usess:${userId}`, h);
  }

  async destroyAll(userId: string, exceptToken?: string) {
    const keep = exceptToken ? sha(exceptToken) : null;
    const hashes = await this.redis.smembers(`usess:${userId}`);
    const drop = hashes.filter((h) => h !== keep);
    if (drop.length) {
      await this.redis.del(...drop.map((h) => `sess:${h}`));
      await this.redis.srem(`usess:${userId}`, ...drop);
    }
  }

  setCookie(res: Response, token: string) {
    res.cookie(COOKIE, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      domain: config.cookieDomain,
      path: '/',
      maxAge: this.ttl * 1000,
    });
  }

  clearCookie(res: Response) {
    res.clearCookie(COOKIE, { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', domain: config.cookieDomain, path: '/' });
  }
}
