import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt, ilike, inArray, isNotNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { Redis } from 'ioredis';
import {
  TRACK_INFO,
  TRACKS,
  LANGUAGE_LABELS,
  checkLanguageFiles,
  isLanguage,
  type FileMap,
  type Language,
  type QuestionDetail,
  type QuestionProgress,
  type QuestionSummary,
  type SolutionPayload,
  type Track,
  type TrackProgress,
} from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { cached, REDIS } from '../redis/redis.module.js';
import { DB, type Db, progress, questions, users } from '../db/db.js';
import { EventsService } from '../events/events.service.js';

type QRow = typeof questions.$inferSelect;
type PRow = typeof progress.$inferSelect;

export const CONTENT_CACHE_PREFIX = 'content:';

/** Languages a question can be solved in (always includes "ts"). */
export const questionLanguages = (q: Pick<QRow, 'languages'>): Language[] => (q.languages?.length ? q.languages.filter(isLanguage) : ['ts']);

/** Throws a 400 unless the question supports the language. */
export function assertLanguage(q: Pick<QRow, 'languages'>, language: Language) {
  const langs = questionLanguages(q);
  if (!langs.includes(language)) {
    throw new BadRequestException({
      statusCode: 400,
      message: `This question can't be solved in ${LANGUAGE_LABELS[language]}. Available: ${langs.map((l) => LANGUAGE_LABELS[l]).join(', ')}.`,
    });
  }
}

/** Throws a 400 when a file name doesn't fit the language. */
export function assertLanguageFiles(language: Language, files: FileMap) {
  const problem = checkLanguageFiles(language, files);
  if (problem) throw new BadRequestException({ statusCode: 400, message: problem });
}

/** A question is visible to everyone when published and not archived; drafts only to their author and admins. */
export function visibleTo(user: UserRow): SQL {
  const base = and(eq(questions.published, true), eq(questions.archived, false))!;
  if (user.role === 'admin') return or(base, eq(questions.source, 'community'))!;
  return or(base, and(eq(questions.source, 'community'), eq(questions.authorId, user.id)))!;
}

export function emptyProgress(): QuestionProgress {
  return { status: null, bookmarked: false, notes: '', bestPassed: 0, bestTotal: 0, levels: [], draftFiles: null, langDrafts: {}, revealedAt: null, solvedAt: null, hintsUsed: 0 };
}

export function toProgress(p: PRow | null | undefined): QuestionProgress {
  if (!p) return emptyProgress();
  return {
    status: p.status ?? null,
    bookmarked: p.bookmarked,
    notes: p.notes,
    bestPassed: p.bestPassed,
    bestTotal: p.bestTotal,
    levels: p.levels,
    draftFiles: p.draftFiles ?? null,
    langDrafts: p.langDrafts ?? {},
    revealedAt: p.revealedAt?.toISOString() ?? null,
    solvedAt: p.solvedAt?.toISOString() ?? null,
    hintsUsed: p.hintsUsed,
  };
}

function toSummary(q: Pick<QRow, 'id' | 'track' | 'number' | 'slug' | 'title' | 'topic' | 'kind' | 'levels' | 'section' | 'source'>, p: Pick<PRow, 'status' | 'bookmarked'> | null, authorName: string | null): QuestionSummary {
  return {
    id: q.id,
    track: q.track as Track,
    number: q.number,
    slug: q.slug,
    title: q.title,
    topic: q.topic,
    kind: q.kind,
    levels: q.levels,
    section: q.section ?? (q.source === 'community' ? 'Community' : null),
    source: q.source === 'community' ? 'community' : 'git',
    authorName,
    status: p?.status ?? null,
    bookmarked: p?.bookmarked ?? false,
  };
}

const summaryCols = {
  id: questions.id,
  track: questions.track,
  number: questions.number,
  slug: questions.slug,
  title: questions.title,
  topic: questions.topic,
  kind: questions.kind,
  levels: questions.levels,
  section: questions.section,
  source: questions.source,
};

@Injectable()
export class ContentService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly events: EventsService,
  ) {}

  async invalidateCache() {
    const keys = await this.redis.keys(`${CONTENT_CACHE_PREFIX}*`);
    if (keys.length) await this.redis.del(...keys);
  }

  async tracks(user: UserRow) {
    // Track totals and sections are the same for everyone (published questions): cache them.
    const base = await cached(this.redis, `${CONTENT_CACHE_PREFIX}tracks`, 600, async () => {
      const rows = await this.db
        .select({ track: questions.track, section: questions.section, n: sql<number>`count(*)::int`, first: sql<number>`min(${questions.number})::int` })
        .from(questions)
        .where(and(eq(questions.published, true), eq(questions.archived, false)))
        .groupBy(questions.track, questions.section);
      return rows;
    });
    const mine = await this.db
      .select({ track: questions.track, status: progress.status, n: sql<number>`count(*)::int` })
      .from(progress)
      .innerJoin(questions, eq(questions.id, progress.questionId))
      .where(and(eq(progress.userId, user.id), isNotNull(progress.status), eq(questions.archived, false), eq(questions.published, true)))
      .groupBy(questions.track, progress.status);

    return {
      tracks: TRACKS.map((t) => {
        const rows = base.filter((r) => r.track === t);
        const sections = rows
          .filter((r) => r.section)
          .sort((a, b) => a.first - b.first)
          .map((r) => r.section!);
        if (rows.some((r) => !r.section && r.first >= 1000)) sections.push('Community'); // community questions sit at 1000+
        const total = rows.reduce((n, r) => n + r.n, 0);
        const p: TrackProgress = {
          track: t,
          total,
          solved: mine.find((m) => m.track === t && m.status === 'solved')?.n ?? 0,
          attempted: mine.find((m) => m.track === t && m.status === 'attempted')?.n ?? 0,
        };
        return { ...TRACK_INFO[t], ...p, sections };
      }),
    };
  }

  async list(user: UserRow, f: { ids?: string[]; track?: string; q?: string; status?: string; bookmarked?: boolean; section?: string; limit?: number }) {
    const where: SQL[] = [visibleTo(user)];
    if (f.ids) where.push(inArray(questions.id, f.ids.length ? f.ids : ['']));
    if (f.track) where.push(eq(questions.track, f.track));
    if (f.section) where.push(f.section === 'Community' ? and(eq(questions.source, 'community'), sql`${questions.section} is null`)! : eq(questions.section, f.section));
    if (f.q) {
      const like = `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
      const num = Number(f.q);
      where.push(or(ilike(questions.title, like), ilike(questions.topic, like), ilike(questions.slug, like), ...(Number.isInteger(num) ? [eq(questions.number, num)] : []))!);
    }
    if (f.status === 'solved') where.push(eq(progress.status, 'solved'));
    if (f.status === 'attempted') where.push(eq(progress.status, 'attempted'));
    if (f.status === 'todo') where.push(sql`${progress.status} is null`);
    if (f.bookmarked) where.push(eq(progress.bookmarked, true));

    const rows = await this.db
      .select({ q: summaryCols, p: { status: progress.status, bookmarked: progress.bookmarked }, author: users.name })
      .from(questions)
      .leftJoin(progress, and(eq(progress.questionId, questions.id), eq(progress.userId, user.id)))
      .leftJoin(users, eq(users.id, questions.authorId))
      .where(and(...where))
      .orderBy(asc(questions.track), asc(questions.number))
      .limit(f.limit ?? 1000);
    return { questions: rows.map((r) => toSummary(r.q, r.p?.status !== undefined ? (r.p as PRow) : null, r.author)) };
  }

  async get(user: UserRow, id: string): Promise<QRow> {
    const [q] = await this.db.select().from(questions).where(and(eq(questions.id, id), visibleTo(user))).limit(1);
    if (!q) throw new NotFoundException({ statusCode: 404, message: 'Question not found.' });
    return q;
  }

  async detail(user: UserRow, id: string): Promise<QuestionDetail> {
    const q = await this.get(user, id);
    const [p] = await this.db.select().from(progress).where(and(eq(progress.userId, user.id), eq(progress.questionId, id))).limit(1);
    const author = q.authorId ? (await this.db.select({ name: users.name }).from(users).where(eq(users.id, q.authorId)).limit(1))[0]?.name ?? null : null;
    const neighbour = async (dir: 'prev' | 'next') => {
      const [n] = await this.db
        .select({ id: questions.id, title: questions.title })
        .from(questions)
        .where(and(eq(questions.track, q.track), eq(questions.published, true), eq(questions.archived, false), dir === 'prev' ? lt(questions.number, q.number) : gt(questions.number, q.number)))
        .orderBy(dir === 'prev' ? sql`${questions.number} desc` : asc(questions.number))
        .limit(1);
      return n ?? null;
    };
    const [prev, next] = await Promise.all([neighbour('prev'), neighbour('next')]);
    const languages = questionLanguages(q);
    const notes: Partial<Record<Language, string>> = {};
    for (const l of languages) {
      const note = q.bridge?.languages?.[l]?.note;
      if (l !== 'ts' && typeof note === 'string' && note) notes[l] = note;
    }
    const pick = <T>(m: Partial<Record<Language, T>>) => Object.fromEntries(Object.entries(m).filter(([l]) => l !== 'ts' && languages.includes(l as Language))) as Partial<Record<Language, T>>;
    const preferred = user.preferredLanguage && isLanguage(user.preferredLanguage) ? user.preferredLanguage : null;
    return {
      ...toSummary(q, p ?? null, author),
      readme: q.readme,
      starterFiles: q.starterFiles,
      testFiles: q.testFiles,
      hasChecks: q.hasChecks,
      hasSolution: Boolean(q.solutionMd || Object.keys(q.solutionFiles).length || Object.keys(q.langSolutions ?? {}).length),
      languages,
      langLevels: pick(q.langLevels ?? {}),
      langNotes: notes,
      langStarters: pick(q.langStarters ?? {}),
      preferredLanguage: preferred,
      progress: { ...toProgress(p), langDrafts: pick(p?.langDrafts ?? {}) },
      prev,
      next,
    };
  }

  /** The reference solution, in `language` when the question has one in it, else the TypeScript one (fallback). */
  async solution(user: UserRow, id: string, language: Language = 'ts'): Promise<SolutionPayload> {
    const q = await this.get(user, id);
    const [p] = await this.db.select({ revealedAt: progress.revealedAt }).from(progress).where(and(eq(progress.userId, user.id), eq(progress.questionId, id))).limit(1);
    await this.touch(user.id, id, p?.revealedAt ? {} : { revealedAt: new Date() });
    await this.events.record(user.id, 'solution_reveal', id);
    const own = language !== 'ts' ? q.langSolutions?.[language] : undefined;
    if (own && Object.keys(own).length) return { solutionMd: q.solutionMd, solutionFiles: own, language, fallback: false };
    return { solutionMd: q.solutionMd, solutionFiles: q.solutionFiles, language: 'ts', fallback: language !== 'ts' };
  }

  async saveDraft(user: UserRow, id: string, files: FileMap | null, language: Language = 'ts') {
    const q = await this.get(user, id);
    if (q.kind === 'reading') throw new ForbiddenException({ statusCode: 403, message: 'Reading questions have no code.' });
    assertLanguage(q, language);
    if (files) assertLanguageFiles(language, files);
    await this.saveLangDraft(user.id, id, language, files);
  }

  /** Saves (or clears, with null) one language's draft. TS lives in draft_files, the rest in lang_drafts. */
  async saveLangDraft(userId: string, questionId: string, language: Language, files: FileMap | null) {
    if (language === 'ts') {
      await this.touch(userId, questionId, { draftFiles: files });
      return;
    }
    const now = new Date();
    const merged = files
      ? sql`${progress.langDrafts} || jsonb_build_object(${language}::text, ${JSON.stringify(files)}::jsonb)`
      : sql`${progress.langDrafts} - ${language}::text`;
    await this.db
      .insert(progress)
      .values({ userId, questionId, langDrafts: files ? { [language]: files } : {}, lastActivityAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: [progress.userId, progress.questionId], set: { langDrafts: merged, lastActivityAt: now, updatedAt: now } });
  }

  async updateProgress(user: UserRow, id: string, body: { bookmarked?: boolean; notes?: string; status?: 'attempted' | 'solved' | null }): Promise<QuestionProgress> {
    const q = await this.get(user, id);
    const patch: Partial<typeof progress.$inferInsert> = {};
    if (body.bookmarked !== undefined) patch.bookmarked = body.bookmarked;
    if (body.notes !== undefined) patch.notes = body.notes;
    if (body.status !== undefined) {
      // Code questions are marked solved by the sandbox, not by hand.
      if (q.kind !== 'reading' && body.status === 'solved') {
        throw new ForbiddenException({ statusCode: 403, message: 'Code questions are marked solved when your code passes all tests.' });
      }
      patch.status = body.status;
      patch.solvedAt = body.status === 'solved' ? new Date() : null;
      if (body.status === 'solved') await this.events.record(user.id, 'question_solved', id, { kind: q.kind });
    }
    const row = await this.touch(user.id, id, patch);
    return toProgress(row);
  }

  /** Upserts the user's progress row for a question, bumping lastActivityAt. */
  async touch(userId: string, questionId: string, patch: Partial<typeof progress.$inferInsert>): Promise<PRow> {
    const [row] = await this.db
      .insert(progress)
      .values({ userId, questionId, ...patch, lastActivityAt: new Date(), updatedAt: new Date() })
      .onConflictDoUpdate({ target: [progress.userId, progress.questionId], set: { ...patch, lastActivityAt: new Date(), updatedAt: new Date() } })
      .returning();
    return row!;
  }
}
