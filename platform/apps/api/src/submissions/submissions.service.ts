import { BadRequestException, Inject, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, QueueEvents } from 'bullmq';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { Redis } from 'ioredis';
import {
  LANGUAGE_LABELS,
  RUN_QUEUE,
  questionLevelIds,
  type Track,
  type CreateSubmissionInput,
  type LevelResult,
  type RunJobData,
  type Submission,
  type SubmissionListItem,
  type SubmissionResult,
} from '@qbank/shared';
import { TooManyRequests, type UserRow } from '../common/http.js';
import { config } from '../config.js';
import { assertLanguage, assertLanguageFiles, ContentService } from '../content/content.service.js';
import { DB, type Db, progress, questions, submissions, users } from '../db/db.js';
import { EventsService } from '../events/events.service.js';
import { RUN_Q } from '../jobs/queues.module.js';
import { StreamService } from '../notifications/stream.service.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';

type SRow = typeof submissions.$inferSelect;
const FINAL = ['passed', 'failed', 'error', 'timeout'] as const;
const PENDING = ['queued', 'running'] as const;

export function toSubmission(s: SRow, queuePosition?: number | null): Submission {
  const final = (FINAL as readonly string[]).includes(s.status);
  return {
    id: s.id,
    questionId: s.questionId,
    mode: s.mode,
    level: s.level ?? null,
    language: s.language ?? 'ts',
    status: s.status,
    createdAt: s.createdAt.toISOString(),
    finishedAt: s.finishedAt?.toISOString() ?? null,
    ...(queuePosition !== undefined ? { queuePosition } : {}),
    ...(final
      ? {
          passed: s.passed ?? 0,
          failed: s.failed ?? 0,
          total: s.total ?? 0,
          levels: s.levels ?? [],
          tests: s.tests ?? [],
          durationMs: s.durationMs ?? 0,
          error: s.error,
          stdout: s.stdout ?? '',
        }
      : {}),
  };
}

/** Keeps the best count per level across attempts. */
function mergeLevels(prev: LevelResult[], next: LevelResult[]): LevelResult[] {
  const out = new Map(prev.map((l) => [l.level, l]));
  for (const l of next) {
    const p = out.get(l.level);
    if (!p || l.passed > p.passed || l.total !== p.total) out.set(l.level, l);
  }
  return [...out.values()];
}

@Injectable()
export class SubmissionsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Submissions');
  private events!: QueueEvents;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(RUN_Q) private readonly queue: Queue<RunJobData, SubmissionResult>,
    private readonly content: ContentService,
    private readonly stream: StreamService,
    private readonly activity: EventsService,
  ) {}

  onModuleInit() {
    // Every API instance listens; updates are idempotent (conditional UPDATE), so only one wins.
    this.events = new QueueEvents(RUN_QUEUE, { connection: new Redis(config.redisUrl, { maxRetriesPerRequest: null }) });
    const isSubmission = (id: string) => /^[0-9a-f-]{36}$/.test(id); // verify-* jobs belong to authoring
    this.events.on('active', ({ jobId }) => void (isSubmission(jobId) && this.markRunning(jobId).catch((e) => this.log.error(e))));
    this.events.on('completed', ({ jobId, returnvalue }) => {
      if (!isSubmission(jobId)) return;
      const result = (typeof returnvalue === 'string' ? JSON.parse(returnvalue) : returnvalue) as SubmissionResult;
      void this.finalize(jobId, result).catch((e) => this.log.error(e));
    });
    this.events.on('failed', ({ jobId, failedReason }) => void (isSubmission(jobId) && this.finalize(jobId, failedResult(failedReason)).catch((e) => this.log.error(e))));
  }

  async onModuleDestroy() {
    await this.events?.close();
  }

  async create(user: UserRow, input: CreateSubmissionInput): Promise<Submission> {
    const wait = await rateLimit(this.redis, `runs:${user.id}`, config.runsPerMinute, 60);
    if (wait) throw new TooManyRequests(wait, `You can run code ${config.runsPerMinute} times a minute. Try again in ${wait} s.`);

    const q = await this.content.get(user, input.questionId);
    if (q.kind === 'reading') throw new BadRequestException({ statusCode: 400, message: 'This question has no code to run.' });
    if (input.mode === 'check' && !q.hasChecks) throw new BadRequestException({ statusCode: 400, message: 'This question has no hidden checks.' });
    const levelIds = questionLevelIds({ track: q.track as Track, kind: q.kind, levels: q.levels });
    if (input.level && !levelIds.includes(input.level)) {
      throw new BadRequestException({ statusCode: 400, message: `This question has no level ${input.level}.` });
    }
    const language = input.language ?? 'ts';
    assertLanguage(q, language);
    if (language !== 'ts' && input.level) {
      const supported = q.langLevels?.[language];
      if (supported && !supported.includes(input.level)) {
        const note = q.bridge?.languages?.[language]?.note;
        throw new BadRequestException({
          statusCode: 400,
          message: `${input.level} can't be run in ${LANGUAGE_LABELS[language]}${supported.length ? ` (it supports ${supported.join(', ')})` : ''}.${typeof note === 'string' && note ? ` ${note}` : ''}`,
        });
      }
    }
    assertLanguageFiles(language, input.files);

    const pending = await this.db
      .select({ id: submissions.id })
      .from(submissions)
      .where(and(eq(submissions.userId, user.id), inArray(submissions.status, [...PENDING])));
    if (pending.length >= 3) throw new TooManyRequests(5, 'You already have 3 runs waiting. Let them finish first.');

    const [row] = await this.db
      .insert(submissions)
      .values({ userId: user.id, questionId: q.id, mode: input.mode, level: input.level ?? null, language, status: 'queued', files: input.files, contentHash: q.contentHash })
      .returning();
    const s = row!;
    // Tests (and checks) always travel with the job, from the database: editing them needs no sandbox rebuild.
    const job: RunJobData = {
      submissionId: s.id,
      questionId: q.id,
      mode: input.mode,
      language,
      files: input.files,
      level: input.level ?? null,
      tests: q.testFiles,
      ...(input.mode === 'check' ? { checks: q.checkFiles } : {}),
      bridge: q.bridge ?? null,
    };
    await this.queue.add('run', job, { jobId: s.id, attempts: 1, removeOnComplete: { age: 3600 }, removeOnFail: { age: 86_400 } });
    // Level mode keeps its own per-level drafts (saved by the editor); don't overwrite them with one level's files.
    if (!input.level) await this.content.saveLangDraft(user.id, q.id, language, input.files);
    if (user.preferredLanguage !== language) await this.db.update(users).set({ preferredLanguage: language }).where(eq(users.id, user.id));
    await this.markAttempted(user.id, q.id);
    await this.activity.record(user.id, 'run_submitted', q.id, { mode: input.mode, language });
    const position = await this.queue.getWaitingCount();
    return toSubmission(s, position);
  }

  private async markAttempted(userId: string, questionId: string) {
    const [p] = await this.db.select({ status: progress.status }).from(progress).where(and(eq(progress.userId, userId), eq(progress.questionId, questionId))).limit(1);
    if (!p?.status) await this.content.touch(userId, questionId, { status: 'attempted' });
  }

  private async markRunning(id: string) {
    const [row] = await this.db
      .update(submissions)
      .set({ status: 'running', startedAt: new Date() })
      .where(and(eq(submissions.id, id), eq(submissions.status, 'queued')))
      .returning();
    if (row) await this.stream.publish(row.userId, { type: 'submission', submission: toSubmission(row) });
  }

  /** Stores a result once (idempotent), updates progress, and pushes the result to the browser. */
  async finalize(id: string, r: SubmissionResult) {
    const [row] = await this.db
      .update(submissions)
      .set({
        status: r.status,
        passed: r.passed,
        failed: r.failed,
        total: r.total,
        levels: r.levels,
        tests: r.tests.slice(0, 500),
        durationMs: Math.round(r.durationMs),
        error: r.error?.slice(0, 8000) ?? null,
        stdout: r.stdout?.slice(0, 20_000) ?? '',
        finishedAt: new Date(),
      })
      .where(and(eq(submissions.id, id), inArray(submissions.status, [...PENDING])))
      .returning();
    if (!row) return; // already finalized by another instance, or unknown job

    const [q] = await this.db
      .select({ kind: questions.kind, hasChecks: questions.hasChecks, track: questions.track, levels: questions.levels })
      .from(questions)
      .where(eq(questions.id, row.questionId));
    const [p] = await this.db.select().from(progress).where(and(eq(progress.userId, row.userId), eq(progress.questionId, row.questionId)));
    const patch: Partial<typeof progress.$inferInsert> = {};
    patch.levels = mergeLevels(p?.levels ?? [], r.levels);
    const levelIds = q ? questionLevelIds({ track: q.track as Track, kind: q.kind, levels: q.levels }) : [];
    if (row.level && levelIds.length) {
      // Level mode: the best score is the sum of the best result per level.
      const known = patch.levels.filter((l) => (levelIds as string[]).includes(l.level));
      patch.bestPassed = known.reduce((n, l) => n + l.passed, 0);
      patch.bestTotal = known.reduce((n, l) => n + l.total, 0);
    } else if (!p || r.passed > p.bestPassed || r.total !== p.bestTotal) {
      patch.bestPassed = r.passed;
      patch.bestTotal = r.total;
    }
    // Level mode: solved once every level has passed (in separate runs or one full run).
    const allLevelsPassed =
      levelIds.length > 0 && levelIds.every((id) => patch.levels!.some((l) => l.level === id && l.total > 0 && l.passed === l.total));
    // Bug Squash counts as solved only when the hidden checks pass too.
    const solves =
      (r.status === 'passed' && !row.level && (q?.kind !== 'bugsquash' || !q.hasChecks || row.mode === 'check')) ||
      (r.status === 'passed' && allLevelsPassed);
    if (solves && p?.status !== 'solved') {
      patch.status = 'solved';
      patch.solvedAt = new Date();
      await this.activity.record(row.userId, 'question_solved', row.questionId, { kind: q?.kind, mode: row.mode });
      await this.redis.del('leaderboard');
    }
    await this.content.touch(row.userId, row.questionId, patch);
    await this.stream.publish(row.userId, { type: 'submission', submission: toSubmission(row) });
  }

  async get(user: UserRow, id: string): Promise<Submission> {
    const [row] = await this.db.select().from(submissions).where(and(eq(submissions.id, id), eq(submissions.userId, user.id))).limit(1);
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Submission not found.' });
    if ((PENDING as readonly string[]).includes(row.status)) return this.reconcile(row);
    return toSubmission(row);
  }

  /** Fallback when a queue event was missed (e.g. the API restarted mid-run). */
  private async reconcile(row: SRow): Promise<Submission> {
    const job = await this.queue.getJob(row.id);
    if (job) {
      const state = await job.getState();
      if (state === 'completed' && job.returnvalue) {
        await this.finalize(row.id, job.returnvalue);
        return this.reload(row.id);
      }
      if (state === 'failed') {
        await this.finalize(row.id, failedResult(job.failedReason));
        return this.reload(row.id);
      }
      if (state === 'waiting' || state === 'prioritized') {
        const waiting = await this.queue.getWaiting(0, 200);
        const pos = waiting.findIndex((j) => j.id === row.id);
        return toSubmission(row, pos === -1 ? null : pos + 1);
      }
      if (state === 'active' && row.status === 'queued') await this.markRunning(row.id);
      return toSubmission(row);
    }
    if (Date.now() - row.createdAt.getTime() > 5 * 60_000) {
      await this.finalize(row.id, failedResult('The run was lost (the worker may have restarted). Run it again.'));
      return this.reload(row.id);
    }
    return toSubmission(row);
  }

  private async reload(id: string) {
    const [row] = await this.db.select().from(submissions).where(eq(submissions.id, id));
    return toSubmission(row!);
  }

  async list(user: UserRow, questionId: string | undefined, limit: number): Promise<{ submissions: SubmissionListItem[] }> {
    const rows = await this.db
      .select({
        id: submissions.id,
        questionId: submissions.questionId,
        questionTitle: questions.title,
        mode: submissions.mode,
        level: submissions.level,
        language: submissions.language,
        status: submissions.status,
        passed: submissions.passed,
        total: submissions.total,
        durationMs: submissions.durationMs,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .innerJoin(questions, eq(questions.id, submissions.questionId))
      .where(and(eq(submissions.userId, user.id), ...(questionId ? [eq(submissions.questionId, questionId)] : [])))
      .orderBy(desc(submissions.createdAt))
      .limit(limit);
    return { submissions: rows.map((r) => ({ ...r, level: r.level ?? null, createdAt: r.createdAt.toISOString() })) };
  }
}

function failedResult(reason: string | undefined): SubmissionResult {
  return { status: 'error', passed: 0, failed: 0, total: 0, levels: [], tests: [], durationMs: 0, error: reason || 'The run failed.', stdout: '' };
}
