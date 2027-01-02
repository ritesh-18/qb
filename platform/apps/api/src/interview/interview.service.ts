import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import type { z } from 'zod';
import {
  INTERVIEW_TRACKS,
  INTERVIEW_VERDICTS,
  isLanguage,
  type FileMap,
  type Language,
  type InterviewKind,
  type InterviewReport,
  type InterviewBrief,
  type InterviewSession,
  type InterviewStreamEvent,
  type InterviewSummary,
  type InterviewTurn,
  type InterviewTurnSchema,
  type InterviewVerdict,
  type StartInterviewSchema,
  type Track,
} from '@qbank/shared';
import { createProvider, AiProviderError, type AiProvider, type ChatTurn } from '../ai/providers.js';
import type { UserRow } from '../common/http.js';
import { TooManyRequests } from '../common/http.js';
import { localDate } from '../common/time.js';
import { ContentService, questionLanguages, visibleTo } from '../content/content.service.js';
import { DB, type Db, interviews, interviewTurns, questions } from '../db/db.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';
import { DocsService } from './docs.service.js';
import { END_TOKEN, interviewerPrompt, reportPrompt } from './prompts.js';
import { InterviewSettingsService } from './settings.service.js';

type StartInput = z.infer<typeof StartInterviewSchema>;
type TurnInput = z.infer<typeof InterviewTurnSchema>;
type IvRow = typeof interviews.$inferSelect;
type TurnRow = typeof interviewTurns.$inferSelect;

/** Which question kinds each round uses (custom rounds use the candidate's resume instead). */
const QUESTION_KIND: Record<Exclude<InterviewKind, 'custom'>, 'code' | 'reading'> = { coding: 'code', system_design: 'reading', behavioral: 'reading' };

/** The stored brief also keeps the (contact-free) resume and JD text for the interviewer; clients get only the summary. */
type StoredBrief = InterviewBrief & { resumeText?: string; jdText?: string | null };
const publicBrief = (b: StoredBrief | null | undefined): InterviewBrief | null => {
  if (!b) return null;
  const { resumeText: _r, jdText: _j, ...rest } = b;
  return rest;
};
/** Every model message starts with a user turn; this one stands for the call starting. */
const JOINED = '(The candidate has joined the call. Open the interview.)';

const toTurn = (t: TurnRow): InterviewTurn => ({ id: t.id, role: t.role, content: t.content, createdAt: t.createdAt.toISOString() });

function clamp(n: unknown, lo: number, hi: number, fallback: number): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}
const strings = (v: unknown, max = 6): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 400)).slice(0, max) : [];

/** Pulls the JSON object out of a model reply (tolerates code fences and stray text) and normalises it. */
export function parseReport(text: string): InterviewReport | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const overall = clamp(raw.overall, 1, 5, 3);
  const byScore: InterviewVerdict[] = ['no_hire', 'lean_no', 'lean_hire', 'hire', 'strong_hire'];
  const verdict = INTERVIEW_VERDICTS.includes(raw.verdict as InterviewVerdict) ? (raw.verdict as InterviewVerdict) : byScore[overall - 1]!;
  const dimensions = Array.isArray(raw.dimensions)
    ? (raw.dimensions as Record<string, unknown>[])
        .filter((d) => d && typeof d.name === 'string')
        .slice(0, 8)
        .map((d) => ({ name: String(d.name).slice(0, 60), score: clamp(d.score, 1, 5, 3), comment: String(d.comment ?? '').slice(0, 400) }))
    : [];
  return {
    verdict,
    overall,
    summary: String(raw.summary ?? '').slice(0, 1200),
    dimensions,
    strengths: strings(raw.strengths),
    improvements: strings(raw.improvements),
    nextSteps: strings(raw.nextSteps, 4),
  };
}

@Injectable()
export class InterviewService {
  private readonly log = new Logger('Interview');
  private readonly provider: AiProvider | null = createProvider();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly content: ContentService,
    private readonly settings: InterviewSettingsService,
    private readonly docs: DocsService,
  ) {}

  private dayKey(user: UserRow) {
    return `iv:day:${user.id}:${localDate(new Date(), user.timezone)}`;
  }

  /** What the lobby needs: settings that affect the client, today's allowance, and whether AI is on. */
  async config(user: UserRow) {
    const s = await this.settings.get();
    const used = Number((await this.redis.get(this.dayKey(user))) ?? 0);
    return {
      enabled: s.enabled && Boolean(this.provider),
      aiConfigured: Boolean(this.provider),
      model: s.model || (this.provider ? this.provider.modelFor('interview') : null),
      kinds: s.kinds,
      durations: s.durations,
      defaultDuration: s.defaultDuration,
      dailyLimit: s.dailyLimit,
      usedToday: used,
      voiceEnabled: s.voiceEnabled,
      defaultVoice: s.defaultVoice,
      speechRate: s.speechRate,
      autoSendMs: s.autoSendMs,
      interviewerNames: s.interviewerNames,
    };
  }

  async list(user: UserRow): Promise<InterviewSummary[]> {
    const rows = await this.db
      // Qualified names on purpose: unqualified "id" inside the subquery would mean interview_turns.id.
      .select({ iv: interviews, turns: sql<number>`(select count(*)::int from "interview_turns" t where t."interview_id" = "interviews"."id")` })
      .from(interviews)
      .where(eq(interviews.userId, user.id))
      .orderBy(desc(interviews.startedAt))
      .limit(50);
    return rows.map((r) => ({ ...this.summary(r.iv), turns: r.turns }));
  }

  private summary(iv: IvRow): Omit<InterviewSummary, 'turns'> {
    return {
      id: iv.id,
      kind: iv.kind,
      questionId: iv.questionId,
      questionTitle: iv.questionTitle,
      track: iv.track,
      durationMin: iv.durationMin,
      voice: iv.voice,
      status: iv.status,
      startedAt: iv.startedAt.toISOString(),
      endedAt: iv.endedAt?.toISOString() ?? null,
      verdict: iv.report?.verdict ?? null,
      overall: iv.report?.overall ?? null,
    };
  }

  private async own(user: UserRow, id: string): Promise<IvRow> {
    const [iv] = await this.db.select().from(interviews).where(eq(interviews.id, id)).limit(1);
    if (!iv) throw new NotFoundException({ statusCode: 404, message: 'Interview not found.' });
    if (iv.userId !== user.id) throw new ForbiddenException({ statusCode: 403, message: 'That interview belongs to someone else.' });
    return iv;
  }

  async get(user: UserRow, id: string): Promise<InterviewSession> {
    const iv = await this.own(user, id);
    const turns = await this.db.select().from(interviewTurns).where(eq(interviewTurns.interviewId, id)).orderBy(asc(interviewTurns.createdAt));
    const s = await this.settings.get();
    let questionSlug: string | null = null;
    if (iv.questionId) {
      const [q] = await this.db.select({ slug: questions.slug }).from(questions).where(eq(questions.id, iv.questionId)).limit(1);
      questionSlug = q?.slug ?? null;
    }
    return { ...this.summary(iv), language: isLanguage(iv.language) ? iv.language : 'ts', questionSlug, brief: publicBrief(iv.brief as StoredBrief | null), turns: turns.map(toTurn), report: iv.report ?? null, maxTurns: s.maxTurns };
  }

  async start(user: UserRow, input: StartInput): Promise<InterviewSession> {
    const s = await this.settings.get();
    if (!this.provider) throw new BadRequestException({ statusCode: 400, message: 'The AI interviewer is not configured. Set AI_PROVIDER in the API .env.' });
    if (!s.enabled) throw new BadRequestException({ statusCode: 400, message: 'Mock interviews are switched off. An admin can turn them on in Admin → Interview.' });
    if (!s.kinds.includes(input.kind)) throw new BadRequestException({ statusCode: 400, message: 'That interview type is switched off.' });
    if (!s.durations.includes(input.durationMin)) throw new BadRequestException({ statusCode: 400, message: `Pick one of: ${s.durations.join(', ')} minutes.` });
    const used = Number((await this.redis.get(this.dayKey(user))) ?? 0);
    if (used >= s.dailyLimit) throw new TooManyRequests(3600, `You've started ${s.dailyLimit} interviews today. Try again tomorrow.`);

    let q: typeof questions.$inferSelect | null = null;
    let brief: StoredBrief | null = null;
    if (input.kind === 'custom') {
      if (!input.resumeId) throw new BadRequestException({ statusCode: 400, message: 'Upload or pick a resume first.' });
      const b = await this.docs.brief(user, input.resumeId, input.jdId);
      brief = { ...b.brief, resumeText: b.resumeText, jdText: b.jdText };
    } else {
      const allowed = INTERVIEW_TRACKS[input.kind];
      const qKind = QUESTION_KIND[input.kind];
      if (input.questionId) {
        q = await this.content.get(user, input.questionId);
        if (!allowed.includes(q.track as Track) || q.kind !== qKind) {
          throw new BadRequestException({ statusCode: 400, message: `That question doesn't fit a ${input.kind.replace('_', ' ')} round.` });
        }
      } else {
        const tracks = input.kind === 'coding' && input.track ? [input.track] : [...allowed];
        if (!tracks.every((t) => allowed.includes(t))) throw new BadRequestException({ statusCode: 400, message: 'That track has no questions for this round.' });
        const [pick] = await this.db
          .select()
          .from(questions)
          .where(and(visibleTo(user), inArray(questions.track, tracks), eq(questions.kind, qKind)))
          .orderBy(sql`random()`)
          .limit(1);
        if (!pick) throw new BadRequestException({ statusCode: 400, message: 'No questions available for this round yet.' });
        q = pick;
      }
    }
    const title = q
      ? q.title
      : brief?.jd?.title
        ? `${brief.jd.title}${brief.jd.company ? ` · ${brief.jd.company}` : ''}`
        : `Resume interview${brief?.resume.headline ? ` · ${brief.resume.headline}` : ''}`;

    const [iv] = await this.db
      .insert(interviews)
      .values({
        userId: user.id,
        kind: input.kind,
        questionId: q?.id ?? null,
        questionTitle: title.slice(0, 200),
        track: q?.track ?? null,
        // A random question may not support the language asked for: fall back to TypeScript.
        language: q && questionLanguages(q).includes(input.language) ? input.language : 'ts',
        brief,
        durationMin: input.durationMin,
        voice: input.voice && s.voiceEnabled,
        provider: this.provider.name,
        model: s.model || this.provider.modelFor('interview'),
      })
      .returning();
    await this.redis.multi().incr(this.dayKey(user)).expire(this.dayKey(user), 2 * 86_400).exec();
    return this.get(user, iv!.id);
  }

  /**
   * One exchange: saves what the candidate said (if anything), then streams the interviewer's reply as
   * server-sent events. Validation errors are thrown before the stream starts, so they arrive as JSON.
   */
  async turn(user: UserRow, id: string, input: TurnInput, res: Response, signalFromClient: AbortSignal) {
    const iv = await this.own(user, id);
    if (iv.status !== 'active') throw new BadRequestException({ statusCode: 400, message: 'This interview has ended.' });
    if (!this.provider) throw new BadRequestException({ statusCode: 400, message: 'The AI interviewer is not configured.' });
    const s = await this.settings.get();
    const wait = await rateLimit(this.redis, `iv:${user.id}`, s.perMinute, 60);
    if (wait) throw new TooManyRequests(wait, 'Too many messages in a minute. Take a breath and try again.');

    const [{ n: interviewerTurns } = { n: 0 }] = await this.db
      .select({ n: count() })
      .from(interviewTurns)
      .where(and(eq(interviewTurns.interviewId, id), eq(interviewTurns.role, 'interviewer')));
    if (interviewerTurns >= s.maxTurns) throw new BadRequestException({ statusCode: 400, message: 'This interview reached its turn limit. End it to see your feedback.' });
    if (!input.message && interviewerTurns > 0) {
      // An empty turn is allowed only to retry a reply that failed (the last turn is then the candidate's).
      const [last] = await this.db.select({ role: interviewTurns.role }).from(interviewTurns).where(eq(interviewTurns.interviewId, id)).orderBy(desc(interviewTurns.createdAt)).limit(1);
      if (last?.role !== 'candidate') throw new BadRequestException({ statusCode: 400, message: 'Say or type your answer first.' });
    }

    const q = iv.questionId ? await this.content.get(user, iv.questionId).catch(() => null) : null;
    const language = await this.switchLanguage(iv, q, input.language);
    let candidate: TurnRow | null = null;
    if (input.message) {
      const [row] = await this.db.insert(interviewTurns).values({ interviewId: id, role: 'candidate', content: input.message, files: input.files }).returning();
      candidate = row ?? null;
    }
    const history = await this.db.select().from(interviewTurns).where(eq(interviewTurns.interviewId, id)).orderBy(desc(interviewTurns.createdAt)).limit(40);
    const turns: ChatTurn[] = [
      { role: 'user', content: JOINED },
      ...history.reverse().map((t) => ({ role: t.role === 'candidate' ? ('user' as const) : ('assistant' as const), content: t.content.slice(0, 4000) })),
    ];
    const elapsedMin = (Date.now() - iv.startedAt.getTime()) / 60_000;
    const system = interviewerPrompt({
      kind: iv.kind,
      voice: iv.voice,
      title: iv.questionTitle,
      readme: q?.readme ?? null,
      elapsedMin,
      durationMin: iv.durationMin,
      files: input.files,
      run: input.run,
      language: iv.kind === 'coding' ? language : null,
      name: s.interviewerNames[iv.kind],
      extraInstructions: s.extraInstructions,
      brief: publicBrief(iv.brief as StoredBrief | null),
      resumeText: (iv.brief as StoredBrief | null)?.resumeText ?? null,
      jdText: (iv.brief as StoredBrief | null)?.jdText ?? null,
    });

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const send = (e: InterviewStreamEvent) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    send({ type: 'start', candidate: candidate ? toTurn(candidate) : null });

    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 90_000);
    signalFromClient.addEventListener('abort', () => ctrl.abort());
    let text = '';
    try {
      const usage = await this.provider.stream(
        system,
        turns,
        (d) => {
          text += d;
          send({ type: 'delta', text: d });
        },
        ctrl.signal,
        'interview',
        { maxTokens: s.replyTokens, model: s.model || undefined },
      );
      const ended = text.includes(END_TOKEN);
      const clean = text.replaceAll(END_TOKEN, '').trim();
      if (!clean) throw new AiProviderError('The interviewer went quiet. Try again.');
      const [turn] = await this.db
        .insert(interviewTurns)
        .values({ interviewId: id, role: 'interviewer', content: clean, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut })
        .returning();
      send({ type: 'done', turn: toTurn(turn!), ended });
    } catch (e) {
      const message = e instanceof AiProviderError ? e.message : ctrl.signal.aborted ? 'The interviewer took too long. Try again.' : 'The interviewer failed. Try again.';
      if (!(e instanceof AiProviderError)) this.log.error(`Interview turn failed: ${(e as Error).message}`);
      // Keep the candidate's words: they can retry and the interviewer answers the same message.
      send({ type: 'error', message });
    } finally {
      clearTimeout(timeout);
      res.end();
    }
  }

  /** Ends the interview and writes the scorecard (needs at least two answers to judge). */
  /** Coding rounds: stores the language the candidate switched to (if the question supports it). */
  private async switchLanguage(iv: IvRow, q: { languages: Language[] } | null, next: Language | null | undefined): Promise<Language> {
    const current: Language = isLanguage(iv.language) ? iv.language : 'ts';
    if (iv.kind !== 'coding' || !next || next === current || !q || !questionLanguages(q).includes(next)) return current;
    await this.db.update(interviews).set({ language: next }).where(eq(interviews.id, iv.id));
    iv.language = next;
    return next;
  }

  async end(user: UserRow, id: string, finalFiles: FileMap | null, finalLanguage: Language | null = null): Promise<InterviewSession> {
    const iv = await this.own(user, id);
    if (iv.status !== 'active') return this.get(user, id);
    const turns = await this.db.select().from(interviewTurns).where(eq(interviewTurns.interviewId, id)).orderBy(asc(interviewTurns.createdAt));
    const answers = turns.filter((t) => t.role === 'candidate').length;
    if (answers < 2 || !this.provider) {
      await this.db.update(interviews).set({ status: 'abandoned', endedAt: new Date() }).where(eq(interviews.id, id));
      return this.get(user, id);
    }
    const s = await this.settings.get();
    const q = iv.questionId ? await this.content.get(user, iv.questionId).catch(() => null) : null;
    const language = await this.switchLanguage(iv, q, finalLanguage);
    const transcript = turns.map((t) => `${t.role === 'candidate' ? 'CANDIDATE' : 'INTERVIEWER'}: ${t.content}`).join('\n\n');
    const lastFiles = finalFiles ?? [...turns].reverse().find((t) => t.files && Object.keys(t.files).length)?.files ?? null;
    const system = reportPrompt(iv.kind, iv.questionTitle, q?.readme ?? null, transcript, lastFiles, publicBrief(iv.brief as StoredBrief | null), iv.kind === 'coding' ? language : null);

    let report: InterviewReport | null = null;
    for (let attempt = 0; attempt < 2 && !report; attempt++) {
      let text = '';
      try {
        await this.provider.stream(
          system,
          [{ role: 'user', content: attempt ? 'Return only the JSON object, nothing else.' : 'Write the scorecard JSON for this interview.' }],
          (d) => (text += d),
          AbortSignal.timeout(120_000),
          'feedback',
          { maxTokens: s.reportTokens, model: s.model || undefined },
        );
        report = parseReport(text);
        if (!report) this.log.warn(`Scorecard was not valid JSON (attempt ${attempt + 1}).`);
      } catch (e) {
        this.log.warn(`Scorecard failed: ${(e as Error).message}`);
        if (e instanceof AiProviderError) throw new BadRequestException({ statusCode: 400, message: `Couldn't write the scorecard: ${e.message}` });
      }
    }
    if (!report) throw new BadRequestException({ statusCode: 400, message: "Couldn't write the scorecard this time. Try ending the interview again." });
    await this.db.update(interviews).set({ status: 'completed', endedAt: new Date(), report }).where(eq(interviews.id, id));
    return this.get(user, id);
  }

  async remove(user: UserRow, id: string) {
    await this.own(user, id);
    await this.db.delete(interviews).where(eq(interviews.id, id));
  }

  /** Admin → Interview: usage for the last 7 days. */
  async adminStats() {
    const rows = await this.db
      .select({ status: interviews.status, kind: interviews.kind, n: count() })
      .from(interviews)
      .where(sql`${interviews.startedAt} >= now() - interval '7 days'`)
      .groupBy(interviews.status, interviews.kind);
    return { last7d: rows, provider: this.provider?.name ?? null, defaultModel: this.provider?.modelFor('interview') ?? null };
  }
}
