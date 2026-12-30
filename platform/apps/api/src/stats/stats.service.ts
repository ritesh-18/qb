import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import type { DashboardStats, LeaderboardEntry, Track } from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { addDays, localDate, streaks, zonedToUtc } from '../common/time.js';
import { ContentService } from '../content/content.service.js';
import { DB, type Db, events, progress, questions, submissions, todos, users } from '../db/db.js';
import { cached, REDIS } from '../redis/redis.module.js';
import { SubmissionsService } from '../submissions/submissions.service.js';
import { toTodo } from '../todos/todos.service.js';

const HEATMAP_TYPES = ['run_submitted', 'question_solved', 'question_open'];

@Injectable()
export class StatsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly content: ContentService,
    private readonly submissions: SubmissionsService,
  ) {}

  /** Per local day: all activity, and "streak" activity (runs and solves). */
  private async days(userId: string, tz: string, since: Date) {
    const day = sql<string>`to_char(${events.createdAt} at time zone ${tz}, 'YYYY-MM-DD')`;
    return this.db
      .select({
        day,
        all: sql<number>`count(*)::int`,
        streak: sql<number>`count(*) filter (where ${events.type} in ('run_submitted','question_solved'))::int`,
      })
      .from(events)
      .where(and(eq(events.userId, userId), gte(events.createdAt, since), inArray(events.type, HEATMAP_TYPES)))
      .groupBy(sql`1`); // by position: the tz parameter appears twice, so the expressions would not match
  }

  async dashboard(user: UserRow): Promise<DashboardStats> {
    const tz = user.timezone;
    const today = localDate(new Date(), tz);
    const since = zonedToUtc(addDays(today, -365), 0, 0, tz);
    const [rows, totals, tracks, recent, cont, todayTodos, runsToday] = await Promise.all([
      this.days(user.id, tz, since),
      this.db
        .select({ status: progress.status, n: sql<number>`count(*)::int` })
        .from(progress)
        .where(eq(progress.userId, user.id))
        .groupBy(progress.status),
      this.content.tracks(user),
      this.submissions.list(user, undefined, 6),
      this.db
        .select({ id: questions.id })
        .from(progress)
        .innerJoin(questions, eq(questions.id, progress.questionId))
        .where(and(eq(progress.userId, user.id), or(isNull(progress.status), ne(progress.status, 'solved')), eq(questions.archived, false)))
        .orderBy(desc(progress.lastActivityAt))
        .limit(1),
      this.db
        .select({ t: todos, qTitle: questions.title })
        .from(todos)
        .leftJoin(questions, eq(questions.id, todos.questionId))
        .where(and(eq(todos.userId, user.id), gte(todos.dueAt, zonedToUtc(today, 0, 0, tz)), lt(todos.dueAt, zonedToUtc(addDays(today, 1), 0, 0, tz))))
        .orderBy(todos.dueAt),
      this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(submissions)
        .where(and(eq(submissions.userId, user.id), gte(submissions.createdAt, zonedToUtc(today, 0, 0, tz)))),
    ]);
    const active = new Set(rows.filter((r) => r.streak > 0).map((r) => r.day));
    const s = streaks(active, today);
    const counts = new Map(rows.map((r) => [r.day, r.all]));
    const heatmap: { date: string; count: number }[] = [];
    for (let i = 364; i >= 0; i--) {
      const d = addDays(today, -i);
      heatmap.push({ date: d, count: counts.get(d) ?? 0 });
    }
    let continueQ: DashboardStats['continue'] = null;
    if (cont[0]) continueQ = (await this.content.list(user, { ids: [cont[0].id] })).questions[0] ?? null;
    return {
      streak: s.current,
      longestStreak: s.longest,
      solvedTotal: totals.find((t) => t.status === 'solved')?.n ?? 0,
      attemptedTotal: totals.find((t) => t.status === 'attempted')?.n ?? 0,
      runsToday: runsToday[0]?.n ?? 0,
      tracks: tracks.tracks.map((t) => ({ track: t.track as Track, total: t.total, solved: t.solved, attempted: t.attempted })),
      heatmap,
      recent: recent.submissions,
      continue: continueQ,
      todayTodos: todayTodos.map((r) => toTodo(r.t, r.qTitle)),
    };
  }

  /** Current streak and whether the user already did something that counts today. */
  async streakInfo(user: Pick<UserRow, 'id' | 'timezone'>) {
    const today = localDate(new Date(), user.timezone);
    const rows = await this.days(user.id, user.timezone, new Date(Date.now() - 400 * 86_400_000));
    const active = new Set(rows.filter((r) => r.streak > 0).map((r) => r.day));
    return { streak: streaks(active, today).current, activeToday: active.has(today) };
  }

  async leaderboard(me: UserRow): Promise<{ entries: LeaderboardEntry[] }> {
    const entries = await cached(this.redis, 'leaderboard', 60, async () => {
      const people = await this.db.select({ id: users.id, name: users.name, tz: users.timezone }).from(users).where(isNull(users.disabledAt));
      const solved = await this.db
        .select({ userId: progress.userId, n: sql<number>`count(*)::int` })
        .from(progress)
        .where(eq(progress.status, 'solved'))
        .groupBy(progress.userId);
      const hints = await this.db
        .select({ userId: progress.userId, n: sql<number>`coalesce(sum(${progress.hintsUsed}), 0)::int` })
        .from(progress)
        .groupBy(progress.userId);
      const weekAgo = new Date(Date.now() - 7 * 86_400_000);
      const runs = await this.db
        .select({ userId: submissions.userId, n: sql<number>`count(*)::int` })
        .from(submissions)
        .where(gte(submissions.createdAt, weekAgo))
        .groupBy(submissions.userId);
      const out: Omit<LeaderboardEntry, 'isMe'>[] = [];
      for (const p of people) {
        const rows = await this.days(p.id, p.tz, new Date(Date.now() - 400 * 86_400_000));
        const s = streaks(new Set(rows.filter((r) => r.streak > 0).map((r) => r.day)), localDate(new Date(), p.tz));
        out.push({
          userId: p.id,
          name: p.name,
          solved: solved.find((x) => x.userId === p.id)?.n ?? 0,
          streak: s.current,
          runsThisWeek: runs.find((x) => x.userId === p.id)?.n ?? 0,
          hintsUsed: hints.find((x) => x.userId === p.id)?.n ?? 0,
        });
      }
      return out.sort((a, b) => b.solved - a.solved || b.streak - a.streak || b.runsThisWeek - a.runsThisWeek || a.name.localeCompare(b.name));
    });
    return { entries: entries.map((e) => ({ ...e, isMe: e.userId === me.id })) };
  }
}

