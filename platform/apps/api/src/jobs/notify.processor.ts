import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { type Job, Queue, Worker } from 'bullmq';
import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { DEFAULT_REMINDER_PREFS, NOTIFY_QUEUE } from '@qbank/shared';
import { addDays, localDate, localHour, zonedToUtc } from '../common/time.js';
import { config } from '../config.js';
import { DB, type Db, emailTokens, todos, users } from '../db/db.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { REDIS } from '../redis/redis.module.js';
import { StatsService } from '../stats/stats.service.js';
import { NOTIFY_Q, type NotifyJob } from './queues.module.js';

/**
 * Background jobs that need the database, so they run inside the API process (not the sandbox worker):
 *  - todo reminders (delayed jobs, one per todo)
 *  - an hourly tick: daily digest and "your streak is at risk" in each user's own timezone
 *  - daily maintenance: next month's events partition, expired tokens
 */
@Injectable()
export class NotifyProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private worker?: Worker<NotifyJob>;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(NOTIFY_Q) private readonly queue: Queue<NotifyJob>,
    private readonly notifications: NotificationsService,
    private readonly stats: StatsService,
  ) {}

  async onModuleInit() {
    if (process.env.DISABLE_JOBS === '1') return;
    await this.queue.upsertJobScheduler('hourly-tick', { pattern: '0 * * * *' }, { name: 'hourly-tick', data: { kind: 'hourly-tick' } });
    await this.queue.upsertJobScheduler('maintenance', { pattern: '15 3 * * *' }, { name: 'maintenance', data: { kind: 'maintenance' } });
    this.worker = new Worker<NotifyJob>(NOTIFY_QUEUE, (job) => this.handle(job), {
      connection: new Redis(config.redisUrl, { maxRetriesPerRequest: null }),
      concurrency: 5,
    });
    this.worker.on('failed', (job, err) => this.log.error(`${job?.name} failed: ${err.message}`));
    await this.maintenance().catch((e) => this.log.error(`maintenance: ${(e as Error).message}`));
  }

  async onModuleDestroy() {
    await this.worker?.close();
  }

  private async handle(job: Job<NotifyJob>) {
    const d = job.data;
    if (d.kind === 'todo-reminder') return this.todoReminder(d.todoId, d.remindAt);
    if (d.kind === 'hourly-tick') return this.hourly();
    if (d.kind === 'maintenance') return this.maintenance();
  }

  async todoReminder(todoId: string, remindAt: string) {
    const [row] = await this.db.select({ t: todos, u: users }).from(todos).innerJoin(users, eq(users.id, todos.userId)).where(eq(todos.id, todoId)).limit(1);
    // Skip if done, deleted, or the reminder was moved since this job was scheduled.
    if (!row || row.t.doneAt || row.t.remindAt?.toISOString() !== remindAt || row.u.disabledAt) return;
    const prefs = { ...DEFAULT_REMINDER_PREFS, ...row.u.reminderPrefs };
    const when = new Intl.DateTimeFormat('en-IN', { timeZone: row.u.timezone, dateStyle: 'medium', timeStyle: row.t.allDay ? undefined : 'short' }).format(row.t.dueAt);
    await this.notifications.notify(
      row.u.id,
      {
        type: 'todo_reminder',
        title: `Reminder: ${row.t.title}`,
        body: `Due ${when}.${row.t.notes ? `\n${row.t.notes.split('\n')[0]}` : ''}`,
        link: row.t.questionId ? `/q/${row.t.questionId}` : '/calendar',
      },
      { inApp: prefs.inAppTodoReminders, email: prefs.emailTodoReminders, ctaLabel: row.t.questionId ? 'Open the question' : 'Open calendar' },
    );
  }

  async hourly() {
    const now = new Date();
    const people = await this.db.select().from(users).where(isNull(users.disabledAt));
    for (const u of people) {
      const prefs = { ...DEFAULT_REMINDER_PREFS, ...u.reminderPrefs };
      const hour = localHour(now, u.timezone);
      const today = localDate(now, u.timezone);
      if (prefs.dailyDigest && hour === prefs.digestHour && (await this.redis.set(`digest:${u.id}:${today}`, '1', 'EX', 90_000, 'NX'))) {
        const [{ n } = { n: 0 }] = await this.db
          .select({ n: sql<number>`count(*)::int` })
          .from(todos)
          .where(and(eq(todos.userId, u.id), isNull(todos.doneAt), gte(todos.dueAt, zonedToUtc(today, 0, 0, u.timezone)), lt(todos.dueAt, zonedToUtc(addDays(today, 1), 0, 0, u.timezone))));
        const { streak } = await this.stats.streakInfo(u);
        await this.notifications.notify(
          u.id,
          {
            type: 'digest',
            title: n ? `Today: ${n} todo${n === 1 ? '' : 's'} planned` : 'Nothing planned today',
            body: `${n ? `You have ${n} todo${n === 1 ? '' : 's'} on your calendar today.` : 'Pick one question and keep the habit going.'}\n${streak ? `Current streak: ${streak} day${streak === 1 ? '' : 's'}.` : 'Start a streak today.'}`,
            link: '/dashboard',
          },
          { inApp: true, email: true, ctaLabel: 'Open dashboard' },
        );
      }
      if (prefs.streakWarning && hour === 20) {
        const { streak, activeToday } = await this.stats.streakInfo(u);
        if (streak > 0 && !activeToday && (await this.redis.set(`streakwarn:${u.id}:${today}`, '1', 'EX', 90_000, 'NX'))) {
          await this.notifications.notify(
            u.id,
            { type: 'streak', title: `Your ${streak}-day streak ends at midnight`, body: 'Run code on any question (or finish a reading) to keep it.', link: '/dashboard' },
            { inApp: true, email: prefs.emailTodoReminders, ctaLabel: 'Keep the streak' },
          );
        }
      }
    }
  }

  async maintenance() {
    // Create next month's events partition ahead of time (the DEFAULT partition must stay empty).
    await this.db.execute(sql`select ensure_event_partition(date_trunc('month', now())::date)`);
    await this.db.execute(sql`select ensure_event_partition((date_trunc('month', now()) + interval '1 month')::date)`);
    await this.db.delete(emailTokens).where(lt(emailTokens.expiresAt, new Date(Date.now() - 7 * 86_400_000)));
  }
}
