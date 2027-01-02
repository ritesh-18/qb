import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import type { z } from 'zod';
import {
  isLanguage,
  questionLevelIds,
  type AiChatSchema,
  type AiMessage,
  type AiMode,
  type AiStatus,
  type AiStreamEvent,
  type AiThread,
  type AiUsageRow,
  type LevelId,
  type Track,
} from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { TooManyRequests } from '../common/http.js';
import { localDate } from '../common/time.js';
import { config } from '../config.js';
import { ContentService, questionLanguages } from '../content/content.service.js';
import { aiMessages, aiThreads, DB, type Db, progress, submissions, users } from '../db/db.js';
import { EventsService } from '../events/events.service.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';
import { buildSystemPrompt, defaultUserMessage } from './prompts.js';
import { AiProviderError, createProvider, type AiProvider, type ChatTurn } from './providers.js';

type Input = z.infer<typeof AiChatSchema>;
type MsgRow = typeof aiMessages.$inferSelect;

const toMessage = (m: MsgRow): AiMessage => ({ id: m.id, role: m.role, mode: m.mode as AiMode, content: m.content, createdAt: m.createdAt.toISOString() });

/** The "## L2 · …" section of a README (up to the next "## " heading). */
function levelSection(readme: string, level: LevelId): string | null {
  const lines = readme.split('\n');
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${level}\\b`).test(l));
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^##\s/.test(lines[i]!)) { end = i; break; }
  return lines.slice(start, end).join('\n');
}

/** USD per 1M tokens for a stored model name (admin estimate only). */
function priceFor(model: string | null): { in: number; out: number } {
  const b = config.ai.bedrock;
  if (model === b.fastModel) return b.fastPrice;
  if (model === b.smartModel) return b.smartPrice;
  return { in: config.ai.priceIn, out: config.ai.priceOut };
}

@Injectable()
export class AiService {
  private readonly log = new Logger('AI');
  private readonly provider: AiProvider | null = createProvider();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly content: ContentService,
    private readonly events: EventsService,
  ) {
    if (config.ai.provider && !this.provider) this.log.warn(`AI_PROVIDER=${config.ai.provider} but its API key is missing: the assistant is off.`);
    if (this.provider) this.log.log(`Assistant on: ${this.provider.name} (${this.provider.model})`);
  }

  private dayKey(user: UserRow) {
    return `ai:day:${user.id}:${localDate(new Date(), user.timezone)}`;
  }

  async status(user: UserRow): Promise<AiStatus> {
    const used = Number((await this.redis.get(this.dayKey(user))) ?? 0);
    return {
      enabled: Boolean(this.provider),
      provider: this.provider?.name ?? null,
      model: this.provider?.model ?? null,
      dailyLimit: config.ai.dailyLimit,
      usedToday: used,
    };
  }

  private async threadFor(user: UserRow, scope: string, create: boolean) {
    const [t] = await this.db.select().from(aiThreads).where(and(eq(aiThreads.userId, user.id), eq(aiThreads.scope, scope))).limit(1);
    if (t || !create) return t ?? null;
    const [n] = await this.db
      .insert(aiThreads)
      .values({ userId: user.id, scope })
      .onConflictDoUpdate({ target: [aiThreads.userId, aiThreads.scope], set: { updatedAt: new Date() } })
      .returning();
    return n!;
  }

  async thread(user: UserRow, questionId: string | null): Promise<AiThread> {
    const scope = questionId ?? 'general';
    const t = await this.threadFor(user, scope, false);
    if (!t) return { threadId: null, scope, messages: [] };
    const rows = await this.db.select().from(aiMessages).where(eq(aiMessages.threadId, t.id)).orderBy(desc(aiMessages.createdAt)).limit(100);
    return { threadId: t.id, scope, messages: rows.reverse().map(toMessage) };
  }

  async clear(user: UserRow, questionId: string | null) {
    const t = await this.threadFor(user, questionId ?? 'general', false);
    if (t) await this.db.delete(aiThreads).where(eq(aiThreads.id, t.id));
  }

  /**
   * Validates and builds everything first (so errors are normal JSON responses), then streams the
   * reply as server-sent events on `res`.
   */
  async chat(user: UserRow, input: Input, res: Response, signalFromClient: AbortSignal) {
    if (!this.provider) throw new BadRequestException({ statusCode: 400, message: 'The AI assistant is not configured. Set AI_PROVIDER and its API key in .env.' });
    const mode = input.mode;
    if ((mode === 'chat' || mode === 'feedback') && !input.message) {
      throw new BadRequestException({ statusCode: 400, message: mode === 'feedback' ? 'Paste your answer first.' : 'Type a question first.' });
    }

    // Limits: per minute (bursts) and per day (cost), counted in the user's own day.
    const wait = await rateLimit(this.redis, `ai:${user.id}`, config.ai.perMinute, 60);
    if (wait) throw new TooManyRequests(wait, `Slow down a little: ${config.ai.perMinute} messages a minute.`);
    const used = Number((await this.redis.get(this.dayKey(user))) ?? 0);
    if (used >= config.ai.dailyLimit) {
      throw new TooManyRequests(3600, `You've used all ${config.ai.dailyLimit} assistant messages for today. They reset at midnight.`);
    }

    // Context.
    let run: (typeof submissions.$inferSelect) | null = null;
    let questionId = input.questionId;
    if (mode === 'debug' || mode === 'review') {
      if (!input.submissionId) throw new BadRequestException({ statusCode: 400, message: 'Which run? (submissionId missing)' });
      const [s] = await this.db.select().from(submissions).where(and(eq(submissions.id, input.submissionId), eq(submissions.userId, user.id))).limit(1);
      if (!s) throw new NotFoundException({ statusCode: 404, message: 'Run not found.' });
      if (mode === 'review' && s.status !== 'passed') throw new BadRequestException({ statusCode: 400, message: 'Reviews are for passing runs. Ask "why is it failing" instead.' });
      if (mode === 'debug' && s.status === 'passed') throw new BadRequestException({ statusCode: 400, message: 'That run passed. Ask for a review instead.' });
      if (s.status === 'queued' || s.status === 'running') throw new BadRequestException({ statusCode: 400, message: 'Wait for the run to finish.' });
      run = s;
      questionId = s.questionId;
    }
    const q = questionId ? await this.content.get(user, questionId) : null;
    if ((mode === 'hint' || mode === 'interview' || mode === 'feedback') && !q) {
      throw new BadRequestException({ statusCode: 400, message: 'Open a question first.' });
    }
    const level = input.level ?? (run?.level as LevelId | null) ?? null;
    const levelIds = q ? questionLevelIds({ track: q.track as Track, kind: q.kind, levels: q.levels }) : [];
    const [p] = q ? await this.db.select().from(progress).where(and(eq(progress.userId, user.id), eq(progress.questionId, q.id))).limit(1) : [];
    const system = buildSystemPrompt({
      mode,
      hintStep: input.hintStep,
      question: q ? { title: q.title, track: q.track, kind: q.kind, readme: q.readme } : null,
      level: level && levelIds.includes(level) ? level : null,
      levelSection: q && level ? levelSection(q.readme, level) : null,
      files: run ? run.files : input.files,
      // Debug / review talk about the run, so its language wins; otherwise what the editor says.
      language: run ? (isLanguage(run.language) ? run.language : 'ts') : q && q.kind !== 'reading' ? (input.language && questionLanguages(q).includes(input.language) ? input.language : 'ts') : null,
      run: run
        ? { status: run.status, passed: run.passed ?? 0, total: run.total ?? 0, error: run.error, tests: run.tests ?? [], stdout: run.stdout ?? '' }
        : null,
      // The reference solution is shared only after the user revealed it themselves.
      solutionMd: q && p?.revealedAt && (mode === 'chat' || mode === 'review') ? q.solutionMd : null,
    });

    const thread = (await this.threadFor(user, q?.id ?? 'general', true))!;
    const history = await this.db
      .select({ role: aiMessages.role, content: aiMessages.content })
      .from(aiMessages)
      .where(eq(aiMessages.threadId, thread.id))
      .orderBy(desc(aiMessages.createdAt))
      .limit(12);
    const visible = input.message || defaultUserMessage(mode, input.hintStep, level);
    const turns: ChatTurn[] = [...history.reverse().map((h) => ({ role: h.role, content: h.content.slice(0, 4000) })), { role: 'user', content: visible }];

    const [userMsg] = await this.db.insert(aiMessages).values({ threadId: thread.id, userId: user.id, role: 'user', mode, content: visible }).returning();
    await this.redis.multi().incr(this.dayKey(user)).expire(this.dayKey(user), 2 * 86_400).exec();

    // Stream.
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    const send = (e: AiStreamEvent) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    send({ type: 'start', threadId: thread.id, userMessage: toMessage(userMsg!) });

    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 60_000);
    signalFromClient.addEventListener('abort', () => ctrl.abort());
    let text = '';
    try {
      const usage = await this.provider.stream(system, turns, (d) => {
        text += d;
        send({ type: 'delta', text: d });
      }, ctrl.signal, mode);
      if (!text.trim()) throw new AiProviderError('The model returned an empty reply. Try rephrasing.');
      const [msg] = await this.db
        .insert(aiMessages)
        .values({ threadId: thread.id, userId: user.id, role: 'assistant', mode, content: text, provider: this.provider.name, model: this.provider.modelFor(mode), tokensIn: usage.tokensIn, tokensOut: usage.tokensOut })
        .returning();
      await this.db.update(aiThreads).set({ updatedAt: new Date() }).where(eq(aiThreads.id, thread.id));
      if (mode === 'hint' && q) {
        // First hint inserts 1; later ones add 1 (an expression can't go in the INSERT half).
        await this.db
          .insert(progress)
          .values({ userId: user.id, questionId: q.id, hintsUsed: 1, lastActivityAt: new Date(), updatedAt: new Date() })
          .onConflictDoUpdate({
            target: [progress.userId, progress.questionId],
            set: { hintsUsed: sql`${progress.hintsUsed} + 1`, lastActivityAt: new Date(), updatedAt: new Date() },
          });
        await this.events.record(user.id, 'hint_open', q.id, { ai: true, step: input.hintStep, level });
      }
      send({ type: 'done', message: toMessage(msg!), usedToday: used + 1, dailyLimit: config.ai.dailyLimit });
    } catch (e) {
      const aborted = ctrl.signal.aborted && !text;
      const message = e instanceof AiProviderError ? e.message : aborted ? 'The assistant took too long. Try again.' : 'The assistant failed. Try again.';
      if (!(e instanceof AiProviderError)) this.log.error(`AI stream failed: ${(e as Error).message}`);
      else this.log.warn(message);
      // A failed reply doesn't use up the user's daily allowance.
      await this.redis.decr(this.dayKey(user));
      if (text) {
        await this.db.insert(aiMessages).values({ threadId: thread.id, userId: user.id, role: 'assistant', mode, content: `${text}\n\n_(reply cut off)_`, provider: this.provider.name, model: this.provider.modelFor(mode) });
      }
      send({ type: 'error', message });
    } finally {
      clearTimeout(timeout);
      res.end();
    }
  }

  async usage(): Promise<{ users: AiUsageRow[]; provider: string | null; model: string | null }> {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const dayAgo = new Date(Date.now() - 86_400_000);
    const rows = await this.db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        messagesToday: sql<number>`count(*) filter (where ${aiMessages.role} = 'user' and ${aiMessages.createdAt} >= ${dayAgo})::int`,
        messages7d: sql<number>`count(*) filter (where ${aiMessages.role} = 'user')::int`,
        tokensIn7d: sql<number>`coalesce(sum(${aiMessages.tokensIn}), 0)::int`,
        tokensOut7d: sql<number>`coalesce(sum(${aiMessages.tokensOut}), 0)::int`,
      })
      .from(aiMessages)
      .innerJoin(users, eq(users.id, aiMessages.userId))
      .where(gte(aiMessages.createdAt, weekAgo))
      .groupBy(users.id, users.name, users.email)
      .orderBy(asc(users.name));
    // Tokens per user and model, so a fast/smart split is priced per model.
    const tokenRows = await this.db
      .select({
        userId: aiMessages.userId,
        model: aiMessages.model,
        tokensIn: sql<number>`coalesce(sum(${aiMessages.tokensIn}), 0)::int`,
        tokensOut: sql<number>`coalesce(sum(${aiMessages.tokensOut}), 0)::int`,
      })
      .from(aiMessages)
      .where(and(gte(aiMessages.createdAt, weekAgo), eq(aiMessages.role, 'assistant')))
      .groupBy(aiMessages.userId, aiMessages.model);
    const cost = new Map<string, number>();
    for (const t of tokenRows) {
      const price = priceFor(t.model);
      cost.set(t.userId, (cost.get(t.userId) ?? 0) + (t.tokensIn * price.in + t.tokensOut * price.out) / 1_000_000);
    }
    return {
      provider: this.provider?.name ?? null,
      model: this.provider?.model ?? null,
      users: rows.map((r) => ({ ...r, estCost7d: Math.round((cost.get(r.userId) ?? 0) * 10_000) / 10_000 })),
    };
  }
}
