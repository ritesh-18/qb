import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import type { AuthedRequest } from '../common/http.js';
import { DB, type Db, users } from '../db/db.js';
import { REDIS } from '../redis/redis.module.js';
import { IS_ADMIN, IS_PUBLIC } from './decorators.js';
import { COOKIE, SessionsService } from './sessions.service.js';

/** Global guard: loads the user from the session cookie, then enforces @Public / @AdminOnly. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token: string | undefined = req.cookies?.[COOKIE];
    if (token) {
      const userId = await this.sessions.resolve(token);
      if (userId) {
        const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
        if (user && !user.disabledAt) {
          req.user = user;
          req.sessionId = token;
          // Record activity at most every 5 minutes.
          if (await this.redis.set(`active:${user.id}`, '1', 'EX', 300, 'NX')) {
            await this.db.update(users).set({ lastActiveAt: new Date() }).where(eq(users.id, user.id));
          }
        }
      }
    }
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    if (!req.user) throw new UnauthorizedException({ statusCode: 401, message: 'Please log in.' });
    if (this.reflector.getAllAndOverride<boolean>(IS_ADMIN, targets) && req.user.role !== 'admin') {
      throw new ForbiddenException({ statusCode: 403, message: 'Admins only.' });
    }
    return true;
  }
}
