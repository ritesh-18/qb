import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { Public } from './auth/decorators.js';
import { DB, type Db } from './db/db.js';
import { REDIS } from './redis/redis.module.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Public()
  @Get()
  async health() {
    const [db, redis] = await Promise.all([
      this.db.execute(sql`select 1`).then(() => true, () => false),
      this.redis.ping().then((r) => r === 'PONG', () => false),
    ]);
    if (!db || !redis) throw new ServiceUnavailableException({ statusCode: 503, message: 'Unhealthy', db, redis });
    return { ok: true, db, redis };
  }
}
