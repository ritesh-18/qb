import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { BridgeConfig, FileMap, InterviewBrief, Language, LevelId, InterviewReport, JobProfile, LevelResult, ReminderPrefs, ResumeProfile, TestResult, VerifyReport } from '@qbank/shared';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => ts('created_at').notNull().defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  googleId: text('google_id').unique(),
  role: text('role', { enum: ['user', 'admin'] }).notNull().default('user'),
  emailVerifiedAt: ts('email_verified_at'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  reminderPrefs: jsonb('reminder_prefs').$type<ReminderPrefs>().notNull(),
  disabledAt: ts('disabled_at'),
  /** Language of the user's last run; the default on questions that support it. */
  preferredLanguage: text('preferred_language').$type<Language>(),
  lastActiveAt: ts('last_active_at'),
  createdAt: created(),
});

export const invites = pgTable('invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  email: text('email'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  usedBy: uuid('used_by').references(() => users.id, { onDelete: 'set null' }),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  emailedAt: ts('emailed_at'),
  createdAt: created(),
});

/** One-time tokens for email verification and password reset. Only the SHA-256 hash is stored. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['verify', 'reset'] }).notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    createdAt: created(),
  },
  (t) => [index('email_tokens_user_idx').on(t.userId)],
);

/** Synced from the practice/ folders in Git (the source of truth). */
export const questions = pgTable(
  'questions',
  {
    id: text('id').primaryKey(), // "sde/001-lru-cache"
    track: text('track').notNull(),
    number: integer('number').notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    topic: text('topic'),
    section: text('section'),
    kind: text('kind', { enum: ['code', 'bugsquash', 'reading'] }).notNull(),
    readme: text('readme').notNull(),
    solutionMd: text('solution_md').notNull().default(''),
    starterFiles: jsonb('starter_files').$type<FileMap>().notNull().default({}),
    testFiles: jsonb('test_files').$type<FileMap>().notNull().default({}),
    solutionFiles: jsonb('solution_files').$type<FileMap>().notNull().default({}),
    levels: jsonb('levels').$type<string[]>().notNull().default([]),
    hasChecks: boolean('has_checks').notNull().default(false),
    contentHash: text('content_hash').notNull(),
    archived: boolean('archived').notNull().default(false),
    // Community questions (created in the app) vs the Git bank.
    source: text('source', { enum: ['git', 'community'] }).notNull().default('git'),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    published: boolean('published').notNull().default(true),
    checkFiles: jsonb('check_files').$type<FileMap>().notNull().default({}), // hidden checks (sent with check-mode runs, never to the browser)
    // Other languages (from the question folder's starters/, solutions/<lang>/ and bridge.json). TS stays in the columns above.
    langStarters: jsonb('lang_starters').$type<Partial<Record<Language, FileMap>>>().notNull().default({}),
    langSolutions: jsonb('lang_solutions').$type<Partial<Record<Language, FileMap>>>().notNull().default({}),
    bridge: jsonb('bridge').$type<BridgeConfig>(),
    languages: text('languages').array().$type<Language[]>().notNull().default(sql`'{ts}'::text[]`),
    langLevels: jsonb('lang_levels').$type<Partial<Record<Language, LevelId[]>>>().notNull().default({}),
    lastVerify: jsonb('last_verify').$type<VerifyReport>(),
    verifiedHash: text('verified_hash'), // contentHash at the time of a passing verify
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('questions_track_idx').on(t.track, t.number), index('questions_author_idx').on(t.authorId)],
);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    questionId: text('question_id').notNull().references(() => questions.id),
    mode: text('mode', { enum: ['run', 'check'] }).notNull(),
    level: text('level', { enum: ['L1', 'L2', 'L3'] }), // level mode: which level was run (null = all)
    language: text('language').$type<Language>().notNull().default('ts'),
    status: text('status', { enum: ['queued', 'running', 'passed', 'failed', 'error', 'timeout'] }).notNull(),
    passed: integer('passed'),
    failed: integer('failed'),
    total: integer('total'),
    levels: jsonb('levels').$type<LevelResult[]>(),
    tests: jsonb('tests').$type<TestResult[]>(),
    durationMs: integer('duration_ms'),
    error: text('error'),
    stdout: text('stdout'),
    files: jsonb('files').$type<FileMap>().notNull(),
    contentHash: text('content_hash').notNull(), // which version of the question it ran against
    createdAt: created(),
    startedAt: ts('started_at'),
    finishedAt: ts('finished_at'),
  },
  (t) => [
    index('submissions_user_created_idx').on(t.userId, t.createdAt),
    index('submissions_user_question_idx').on(t.userId, t.questionId, t.createdAt),
    index('submissions_status_idx').on(t.status).where(sql`status in ('queued','running')`),
  ],
);

export const progress = pgTable(
  'progress',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    questionId: text('question_id').notNull().references(() => questions.id),
    status: text('status', { enum: ['attempted', 'solved'] }),
    bookmarked: boolean('bookmarked').notNull().default(false),
    notes: text('notes').notNull().default(''),
    bestPassed: integer('best_passed').notNull().default(0),
    bestTotal: integer('best_total').notNull().default(0),
    levels: jsonb('levels').$type<LevelResult[]>().notNull().default([]),
    draftFiles: jsonb('draft_files').$type<FileMap>(), // TypeScript draft
    langDrafts: jsonb('lang_drafts').$type<Partial<Record<Language, FileMap>>>().notNull().default({}), // other languages
    revealedAt: ts('revealed_at'),
    hintsUsed: integer('hints_used').notNull().default(0), // AI hints asked for this question
    solvedAt: ts('solved_at'),
    lastActivityAt: ts('last_activity_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionId] }), index('progress_user_activity_idx').on(t.userId, t.lastActivityAt)],
);

export const todos = pgTable(
  'todos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    notes: text('notes').notNull().default(''),
    questionId: text('question_id').references(() => questions.id, { onDelete: 'set null' }),
    dueAt: ts('due_at').notNull(),
    allDay: boolean('all_day').notNull().default(false),
    remindAt: ts('remind_at'),
    repeat: text('repeat', { enum: ['none', 'daily', 'weekly'] }).notNull().default('none'),
    color: text('color').notNull().default('blue'),
    doneAt: ts('done_at'),
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('todos_user_due_idx').on(t.userId, t.dueAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    link: text('link'),
    readAt: ts('read_at'),
    createdAt: created(),
  },
  (t) => [index('notifications_user_created_idx').on(t.userId, t.createdAt)],
);

/** One AI conversation per user per scope ("general" or a question id). */
export const aiThreads = pgTable(
  'ai_threads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(), // "general" | "<questionId>"
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('ai_threads_user_scope_idx').on(t.userId, t.scope)],
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    threadId: uuid('thread_id').notNull().references(() => aiThreads.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    mode: text('mode').notNull(), // chat | hint | debug | review | interview | feedback
    content: text('content').notNull(),
    provider: text('provider'),
    model: text('model'),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    createdAt: created(),
  },
  (t) => [index('ai_messages_thread_idx').on(t.threadId, t.createdAt), index('ai_messages_user_idx').on(t.userId, t.createdAt)],
);

/** Mock interviews: one row per session, with its turns below. */
export const interviews = pgTable(
  'interviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['coding', 'system_design', 'behavioral', 'custom'] }).notNull(),
    questionId: text('question_id').references(() => questions.id, { onDelete: 'set null' }),
    questionTitle: text('question_title').notNull(),
    track: text('track'),
    /** Coding rounds: the language the candidate codes in (updated when they switch). */
    language: text('language').$type<Language>().notNull().default('ts'),
    durationMin: integer('duration_min').notNull(),
    voice: boolean('voice').notNull().default(true),
    status: text('status', { enum: ['active', 'completed', 'abandoned'] }).notNull().default('active'),
    report: jsonb('report').$type<InterviewReport>(),
    /** Custom interviews: the resume / JD summary, copied at the start. */
    brief: jsonb('brief').$type<InterviewBrief>(),
    provider: text('provider'),
    model: text('model'),
    startedAt: ts('started_at').notNull().defaultNow(),
    endedAt: ts('ended_at'),
  },
  (t) => [index('interviews_user_idx').on(t.userId, t.startedAt)],
);

export const interviewTurns = pgTable(
  'interview_turns',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    interviewId: uuid('interview_id').notNull().references(() => interviews.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['interviewer', 'candidate'] }).notNull(),
    content: text('content').notNull(),
    /** Candidate turns in coding / design rounds: the code or notes at that moment. */
    files: jsonb('files').$type<FileMap>(),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    createdAt: created(),
  },
  (t) => [index('interview_turns_idx').on(t.interviewId, t.createdAt)],
);

/** Small key/value store for settings admins change in the app (e.g. "interview"). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Resumes and job descriptions people upload for custom interviews (text is stored with contact details removed). */
export const candidateDocs = pgTable(
  'candidate_docs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['resume', 'jd'] }).notNull(),
    name: text('name').notNull(),
    text: text('text').notNull(),
    redactions: integer('redactions').notNull().default(0),
    parsed: jsonb('parsed').$type<ResumeProfile | JobProfile>().notNull(),
    createdAt: created(),
  },
  (t) => [index('candidate_docs_user_idx').on(t.userId, t.kind, t.createdAt)],
);
