import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { NOTIFY_QUEUE, RUN_QUEUE, type RunJobData } from '@qbank/shared';
import { REDIS } from '../redis/redis.module.js';

export const RUN_Q = Symbol('RUN_QUEUE');
export const NOTIFY_Q = Symbol('NOTIFY_QUEUE');

export type NotifyJob =
  | { kind: 'todo-reminder'; todoId: string; remindAt: string }
  | { kind: 'hourly-tick' }
  | { kind: 'maintenance' };

@Global()
@Module({
  providers: [
    { provide: RUN_Q, inject: [REDIS], useFactory: (redis: Redis) => new Queue<RunJobData>(RUN_QUEUE, { connection: redis }) },
    { provide: NOTIFY_Q, inject: [REDIS], useFactory: (redis: Redis) => new Queue<NotifyJob>(NOTIFY_QUEUE, { connection: redis }) },
  ],
  exports: [RUN_Q, NOTIFY_Q],
})
export class QueuesModule implements OnApplicationShutdown {
  constructor(
    @Inject(RUN_Q) private readonly runs: Queue,
    @Inject(NOTIFY_Q) private readonly notify: Queue,
  ) {}
  async onApplicationShutdown() {
    await Promise.allSettled([this.runs.close(), this.notify.close()]);
  }
}
