import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { z } from 'zod';
import { TrackEventSchema } from '@qbank/shared';
import { CurrentUser, TooManyRequests, type UserRow, Zod } from '../common/http.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';
import { EventsService } from './events.service.js';

@Controller('events')
export class EventsController {
  constructor(
    private readonly events: EventsService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Post()
  @HttpCode(204)
  async track(@CurrentUser() user: UserRow, @Body(new Zod(TrackEventSchema)) body: z.infer<typeof TrackEventSchema>) {
    const wait = await rateLimit(this.redis, `events:${user.id}`, 60, 60);
    if (wait) throw new TooManyRequests(wait);
    await this.events.recordMany(
      user.id,
      body.events.map((e) => ({
        type: e.type,
        questionId: e.questionId ?? null,
        // Keep payloads small and bounded.
        payload: e.type === 'question_time' ? { seconds: Math.min(Math.max(Number(e.payload?.seconds) || 0, 0), 4 * 3600) } : Object.fromEntries(Object.entries(e.payload ?? {}).slice(0, 10).map(([k, v]) => [k.slice(0, 40), typeof v === 'string' ? v.slice(0, 200) : v])),
      })),
    );
  }
}
