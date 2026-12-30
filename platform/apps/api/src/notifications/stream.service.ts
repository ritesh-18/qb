import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';
import { interval, map, merge, Observable, Subject } from 'rxjs';
import type { StreamEvent } from '@qbank/shared';
import { REDIS, REDIS_SUB } from '../redis/redis.module.js';

const CHANNEL = 'qb:user-events';

export interface SseMessage {
  data: string;
}

/**
 * Live events for the browser (SSE). Every API instance subscribes to one Redis channel and
 * forwards events to the users connected to it, so this works with several API instances.
 */
@Injectable()
export class StreamService implements OnModuleInit {
  private readonly log = new Logger('Stream');
  private readonly clients = new Map<string, Set<Subject<StreamEvent>>>();

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(REDIS_SUB) private readonly sub: Redis,
  ) {}

  async onModuleInit() {
    await this.sub.subscribe(CHANNEL);
    this.sub.on('message', (_channel, raw) => {
      try {
        const { userId, event } = JSON.parse(raw) as { userId: string; event: StreamEvent };
        this.clients.get(userId)?.forEach((s) => s.next(event));
      } catch (e) {
        this.log.warn(`bad message: ${(e as Error).message}`);
      }
    });
  }

  async publish(userId: string, event: StreamEvent) {
    await this.redis.publish(CHANNEL, JSON.stringify({ userId, event }));
  }

  connect(userId: string): Observable<SseMessage> {
    return new Observable<SseMessage>((subscriber) => {
      const subject = new Subject<StreamEvent>();
      let set = this.clients.get(userId);
      if (!set) this.clients.set(userId, (set = new Set()));
      set.add(subject);
      const sub = merge(subject, interval(25_000).pipe(map((): StreamEvent => ({ type: 'ping' }))))
        .pipe(map((e) => ({ data: JSON.stringify(e) })))
        .subscribe(subscriber);
      subscriber.next({ data: JSON.stringify({ type: 'ping' }) });
      return () => {
        sub.unsubscribe();
        set!.delete(subject);
        if (set!.size === 0) this.clients.delete(userId);
      };
    });
  }
}
