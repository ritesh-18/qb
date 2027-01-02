import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, QueueEvents } from 'bullmq';
import { and, count, desc, eq, max, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { createHash, randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  RUN_QUEUE,
  TRACK_INFO,
  type AuthoredQuestion,
  type AuthoredQuestionListItem,
  type AuthoredQuestionSchema,
  type FileMap,
  type RunJobData,
  type SubmissionResult,
  type Track,
  type UpdateAuthoredQuestionSchema,
  type VerifyReport,
} from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { config } from '../config.js';
import { ContentService } from '../content/content.service.js';
import { DB, type Db, progress, questions, submissions, users } from '../db/db.js';
import { EventsService } from '../events/events.service.js';
import { RUN_Q } from '../jobs/queues.module.js';

type QRow = typeof questions.$inferSelect;
type Input = z.infer<typeof AuthoredQuestionSchema>;
type Patch = z.infer<typeof UpdateAuthoredQuestionSchema>;

const hashOf = (...parts: unknown[]) => createHash('sha1').update(JSON.stringify(parts)).digest('hex');
const contentHash = (q: Pick<QRow, 'readme' | 'starterFiles' | 'testFiles' | 'checkFiles' | 'solutionFiles' | 'solutionMd'>) =>
  hashOf(q.readme, q.starterFiles, q.testFiles, q.checkFiles, q.solutionFiles, q.solutionMd);

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'question'
  );
}

const levelsOf = (md: string) => [...md.matchAll(/^##\s+(L\d\b.*)$/gm)].map((m) => m[1]!.trim());

function failure(message: string): SubmissionResult {
  return { status: 'error', passed: 0, failed: 0, total: 0, levels: [], tests: [], durationMs: 0, error: message, stdout: '' };
}

@Injectable()
export class AuthoringService implements OnModuleInit, OnModuleDestroy {
  private events!: QueueEvents;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(RUN_Q) private readonly queue: Queue<RunJobData, SubmissionResult>,
    private readonly content: ContentService,
    private readonly activity: EventsService,
  ) {}

  onModuleInit() {
    this.events = new QueueEvents(RUN_QUEUE, { connection: new Redis(config.redisUrl, { maxRetriesPerRequest: null }) });
  }
  async onModuleDestroy() {
    await this.events?.close();
  }

  private toAuthored(q: QRow, authorName: string): AuthoredQuestion {
    return {
      id: q.id,
      track: q.track as Track,
      slug: q.slug,
      title: q.title,
      topic: q.topic,
      section: q.section,
      kind: q.kind,
      readme: q.readme,
      starterFiles: q.starterFiles,
      testFiles: q.testFiles,
      checkFiles: q.checkFiles,
      solutionMd: q.solutionMd,
      solutionFiles: q.solutionFiles,
      status: q.published && !q.archived ? 'published' : 'draft',
      authorId: q.authorId ?? '',
      authorName,
      verified: q.kind === 'reading' || q.verifiedHash === q.contentHash,
      lastVerify: q.lastVerify ?? null,
      createdAt: q.createdAt.toISOString(),
      updatedAt: q.updatedAt.toISOString(),
    };
  }

  private async load(user: UserRow, id: string): Promise<{ q: QRow; authorName: string }> {
    const [row] = await this.db
      .select({ q: questions, authorName: users.name })
      .from(questions)
      .leftJoin(users, eq(users.id, questions.authorId))
      .where(and(eq(questions.id, id), eq(questions.source, 'community')))
      .limit(1);
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Question not found.' });
    if (row.q.authorId !== user.id && user.role !== 'admin') throw new ForbiddenException({ statusCode: 403, message: 'Only the author or an admin can edit this question.' });
    return { q: row.q, authorName: row.authorName ?? 'Unknown' };
  }

  private checkCode(kind: string, f: { starterFiles: FileMap; testFiles: FileMap; solutionFiles: FileMap }) {
    if (kind === 'reading') return;
    const missing = [
      !Object.keys(f.starterFiles).length && 'a starter file',
      !Object.keys(f.testFiles).length && 'a test file',
      !Object.keys(f.solutionFiles).length && 'a solution file',
    ].filter(Boolean);
    if (missing.length) throw new BadRequestException({ statusCode: 400, message: `A code question needs ${missing.join(', ')}.` });
  }

  async list(user: UserRow): Promise<{ questions: AuthoredQuestionListItem[] }> {
    const rows = await this.db
      .select({ q: questions, authorName: users.name })
      .from(questions)
      .leftJoin(users, eq(users.id, questions.authorId))
      .where(and(eq(questions.source, 'community'), user.role === 'admin' ? sql`true` : eq(questions.authorId, user.id), eq(questions.archived, false)))
      .orderBy(desc(questions.updatedAt));
    return {
      questions: rows.map(({ q, authorName }) => {
        const a = this.toAuthored(q, authorName ?? 'Unknown');
        return { id: a.id, track: a.track, title: a.title, kind: a.kind, status: a.status, verified: a.verified, authorName: a.authorName, updatedAt: a.updatedAt };
      }),
    };
  }

  async get(user: UserRow, id: string) {
    const { q, authorName } = await this.load(user, id);
    return this.toAuthored(q, authorName);
  }

  async create(user: UserRow, input: Input): Promise<AuthoredQuestion> {
    const kind = TRACK_INFO[input.track].kind;
    const files = kind === 'reading' ? { starterFiles: {}, testFiles: {}, checkFiles: {}, solutionFiles: {} } : input;
    this.checkCode(kind, files as never);
    const [{ n } = { n: null }] = await this.db
      .select({ n: max(questions.number) })
      .from(questions)
      .where(and(eq(questions.track, input.track), eq(questions.source, 'community')));
    const number = Math.max(1000, (n ?? 999) + 1); // community questions sort after the Git bank
    const base = slugify(input.title);
    let slug = `u-${base}`;
    for (let i = 2; (await this.db.select({ id: questions.id }).from(questions).where(eq(questions.id, `${input.track}/${slug}`)).limit(1)).length; i++) slug = `u-${base}-${i}`;

    const row = {
      id: `${input.track}/${slug}`,
      track: input.track,
      number,
      slug,
      title: input.title,
      topic: input.topic,
      section: input.section,
      kind,
      readme: input.readme,
      solutionMd: input.solutionMd,
      starterFiles: files.starterFiles,
      testFiles: files.testFiles,
      checkFiles: files.checkFiles,
      solutionFiles: files.solutionFiles,
      levels: levelsOf(input.readme),
      hasChecks: Object.keys(files.checkFiles).length > 0,
      source: 'community' as const,
      authorId: user.id,
      published: false,
    };
    const [q] = await this.db.insert(questions).values({ ...row, contentHash: contentHash(row) }).returning();
    await this.activity.record(user.id, 'question_created', q!.id);
    return this.toAuthored(q!, user.name);
  }

  async update(user: UserRow, id: string, patch: Patch): Promise<AuthoredQuestion> {
    const { q, authorName } = await this.load(user, id);
    const next = { ...q, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as QRow;
    if (q.kind === 'reading') Object.assign(next, { starterFiles: {}, testFiles: {}, checkFiles: {}, solutionFiles: {} });
    this.checkCode(q.kind, next);
    const hash = contentHash(next);
    const [row] = await this.db
      .update(questions)
      .set({
        title: next.title,
        topic: next.topic,
        section: next.section,
        readme: next.readme,
        solutionMd: next.solutionMd,
        starterFiles: next.starterFiles,
        testFiles: next.testFiles,
        checkFiles: next.checkFiles,
        solutionFiles: next.solutionFiles,
        levels: levelsOf(next.readme),
        hasChecks: Object.keys(next.checkFiles).length > 0,
        contentHash: hash,
        updatedAt: new Date(),
        // A published code question whose content changed must be verified again before solvers see it.
        ...(q.published && q.kind !== 'reading' && hash !== q.verifiedHash ? { published: false } : {}),
      })
      .where(eq(questions.id, id))
      .returning();
    await this.content.invalidateCache();
    return this.toAuthored(row!, authorName);
  }

  private async runOnce(q: QRow, files: FileMap): Promise<SubmissionResult> {
    const mode = Object.keys(q.checkFiles).length ? 'check' : 'run';
    const job = await this.queue.add(
      'verify',
      { submissionId: `verify-${randomUUID()}`, questionId: q.id, mode, language: 'ts', files, tests: q.testFiles, checks: q.checkFiles, bridge: null },
      { jobId: `verify-${randomUUID()}`, attempts: 1, removeOnComplete: { age: 600 }, removeOnFail: { age: 3600 } },
    );
    try {
      const r = await job.waitUntilFinished(this.events, 90_000);
      return (typeof r === 'string' ? JSON.parse(r) : r) as SubmissionResult;
    } catch (e) {
      return failure(`Verification run failed: ${(e as Error).message}. Is the worker running?`);
    }
  }

  /** The bank's rule: the reference solution passes every test, and the starter doesn't pass them all. */
  async verify(user: UserRow, id: string): Promise<VerifyReport> {
    const { q } = await this.load(user, id);
    if (q.kind === 'reading') throw new BadRequestException({ statusCode: 400, message: 'Reading questions have nothing to verify.' });
    const [solution, starter] = await Promise.all([this.runOnce(q, q.solutionFiles), this.runOnce(q, q.starterFiles)]);
    const problems: string[] = [];
    if (solution.status !== 'passed' || solution.total === 0) problems.push(solution.total === 0 ? 'The tests found no test cases (or did not compile).' : `The reference solution fails ${solution.failed} of ${solution.total} tests.`);
    if (starter.status === 'passed') problems.push('The starter code already passes every test, so there is nothing to solve. Make the starter throw or return a placeholder.');
    if (solution.total > 0 && !solution.levels.some((l) => /^L\d$/.test(l.level))) problems.push('Name your describe blocks "L1 · ...", "L2 · ..." and "L3 · ..." so results group by level.');
    const ok = problems.length === 0 || (problems.length === 1 && problems[0]!.startsWith('Name your describe'));
    const report: VerifyReport = {
      ok,
      solution,
      starter,
      message: ok ? (problems[0] ? `Verified. Tip: ${problems[0]}` : `Verified: the solution passes all ${solution.total} tests and the starter fails ${starter.failed}.`) : problems.join(' '),
      verifiedAt: new Date().toISOString(),
    };
    await this.db
      .update(questions)
      .set({ lastVerify: report, verifiedHash: ok ? q.contentHash : null })
      .where(and(eq(questions.id, id), eq(questions.contentHash, q.contentHash)));
    return report;
  }

  async publish(user: UserRow, id: string, published: boolean): Promise<AuthoredQuestion> {
    const { q, authorName } = await this.load(user, id);
    if (published && q.kind !== 'reading' && q.verifiedHash !== q.contentHash) {
      throw new BadRequestException({ statusCode: 400, message: 'Verify the question first: the reference solution must pass and the starter must fail.' });
    }
    const [row] = await this.db.update(questions).set({ published, archived: false, updatedAt: new Date() }).where(eq(questions.id, id)).returning();
    await this.content.invalidateCache();
    return this.toAuthored(row!, authorName);
  }

  async remove(user: UserRow, id: string) {
    await this.load(user, id);
    const [{ n } = { n: 0 }] = await this.db.select({ n: count() }).from(submissions).where(eq(submissions.questionId, id));
    if (n > 0) {
      // Keep it for the history of people who solved it, but hide it everywhere.
      await this.db.update(questions).set({ archived: true, published: false, updatedAt: new Date() }).where(eq(questions.id, id));
    } else {
      await this.db.delete(progress).where(eq(progress.questionId, id));
      await this.db.delete(questions).where(eq(questions.id, id));
    }
    await this.content.invalidateCache();
  }

  /** The question in the practice/ Git layout, ready to commit into the bank. */
  async export(user: UserRow, id: string) {
    const { q } = await this.load(user, id);
    const [{ n } = { n: 0 }] = await this.db
      .select({ n: max(questions.number) })
      .from(questions)
      .where(and(eq(questions.track, q.track), eq(questions.source, 'git')));
    const width = q.track === 'bug-squash' || TRACK_INFO[q.track as Track].kind === 'reading' ? 2 : 3;
    const num = String((n ?? 0) + 1).padStart(width, '0');
    const name = `${num}-${q.slug.replace(/^u-/, '')}`;
    const files: Record<string, string> = {};
    if (q.kind === 'reading') {
      files[`${q.track}/${name}.md`] = q.readme;
      return { folder: q.track, files };
    }
    const dir = `${q.track}/${name}`;
    files[`${dir}/README.md`] = q.readme;
    for (const [p, c] of Object.entries(q.starterFiles)) files[`${dir}/src/${p}`] = c;
    for (const [p, c] of Object.entries(q.testFiles)) files[`${dir}/tests/${p}`] = c;
    for (const [p, c] of Object.entries(q.checkFiles)) files[`${dir}/checks/${p}`] = c;
    const answers = q.track === 'bug-squash' ? `bug-squash/answers/${name}` : dir;
    for (const [p, c] of Object.entries(q.solutionFiles)) files[`${answers}/solution/${p}`] = c;
    if (q.solutionMd) files[`${answers}/SOLUTION.md`] = q.solutionMd;
    return { folder: dir, files };
  }
}
