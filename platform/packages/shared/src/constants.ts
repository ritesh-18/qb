// Plain constants and types: no runtime dependencies, safe for the browser bundle.
// ─── Tracks and questions ──────────────────────────────────────────────────

export const TRACKS = ['sde', 'ai', 'dsa', 'bug-squash', 'hld', 'behavioral', 'puzzles'] as const;
export type Track = (typeof TRACKS)[number];

export type QuestionKind = 'code' | 'bugsquash' | 'reading';

export interface TrackInfo {
  id: Track;
  name: string;
  kind: QuestionKind;
  description: string;
}

export const TRACK_INFO: Record<Track, TrackInfo> = {
  sde: { id: 'sde', name: 'Backend & LLD', kind: 'code', description: 'SDE-2 backend, system design in code and low-level design, in TypeScript.' },
  ai: { id: 'ai', name: 'AI Engineer', kind: 'code', description: 'Token counters, chunkers, retrievers, agents and evals, built from scratch.' },
  dsa: { id: 'dsa', name: 'DSA', kind: 'code', description: '150 problems grouped by pattern, each with L1, L2 and L3.' },
  'bug-squash': { id: 'bug-squash', name: 'Bug Squash', kind: 'bugsquash', description: 'Real-looking services with planted bugs. Find them, fix them, pass the hidden checks.' },
  hld: { id: 'hld', name: 'High-Level Design', kind: 'reading', description: '25 system designs and a framework for the HLD round.' },
  behavioral: { id: 'behavioral', name: 'Managerial & Behavioural', kind: 'reading', description: '40 questions with example answers and a story-bank guide.' },
  puzzles: { id: 'puzzles', name: 'Puzzles', kind: 'reading', description: '30 classic puzzles with hidden hints and full solutions.' },
};

export type QuestionStatus = 'solved' | 'attempted' | null;

export interface QuestionSummary {
  id: string; // "sde/001-lru-cache", or "sde/u-<slug>" for a community question
  source: 'git' | 'community';
  authorName: string | null; // community questions only
  track: Track;
  number: number;
  slug: string;
  title: string;
  topic: string | null;
  kind: QuestionKind;
  levels: string[]; // level titles, e.g. ["L1 · The basic cache", ...]
  section: string | null; // group heading from the track README, if any
  status: QuestionStatus;
  bookmarked: boolean;
}

export type FileMap = Record<string, string>; // relative path (e.g. "index.ts") -> content

// ─── Languages ─────────────────────────────────────────────────────────────

/** Languages a learner can solve a code question in. TypeScript is the bank's own language. */
export const LANGUAGES = ['ts', 'js', 'python', 'java', 'cpp'] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = { ts: 'TypeScript', js: 'JavaScript', python: 'Python', java: 'Java', cpp: 'C++' };
/** Monaco editor language ids. */
export const LANGUAGE_MONACO_IDS: Record<Language, string> = { ts: 'typescript', js: 'javascript', python: 'python', java: 'java', cpp: 'cpp' };
/** File extensions a learner's files may have, per language. */
export const LANGUAGE_EXTENSIONS: Record<Language, readonly string[]> = {
  ts: ['.ts'],
  js: ['.js'],
  python: ['.py'],
  java: ['.java'],
  cpp: ['.cpp', '.h', '.hpp'],
};
/** The starter file of each non-TS language, in a question's starters/ folder (TS starters stay in src/). */
export const LANGUAGE_STARTER_FILES: Record<Exclude<Language, 'ts'>, string> = { js: 'index.js', python: 'solution.py', java: 'Solution.java', cpp: 'solution.cpp' };

export const isLanguage = (x: unknown): x is Language => typeof x === 'string' && (LANGUAGES as readonly string[]).includes(x);

/** Language of a file path by its extension (for the editor), or null. Test files (*.test.ts) are TypeScript. */
export function languageOfPath(path: string): Language | null {
  const ext = /\.[a-z]+$/i.exec(path)?.[0]?.toLowerCase() ?? '';
  for (const l of LANGUAGES) if (LANGUAGE_EXTENSIONS[l].includes(ext)) return l;
  return null;
}

/**
 * Checks a learner's file names for a language: right extensions, no "..", no absolute paths.
 * Returns an error message, or null when the files are fine. Used by the API and the runner.
 */
export function checkLanguageFiles(language: Language, files: FileMap): string | null {
  const exts = LANGUAGE_EXTENSIONS[language];
  for (const path of Object.keys(files)) {
    if (path.includes('..') || path.startsWith('/') || path.includes('\\')) return `Invalid file path "${path}".`;
    if (!exts.some((e) => path.endsWith(e))) {
      return `"${path}" is not a ${LANGUAGE_LABELS[language]} file. ${LANGUAGE_LABELS[language]} files must end in ${exts.join(', ')}.`;
    }
  }
  return null;
}

/** One non-TS language in a question's bridge.json. */
export interface BridgeLanguage {
  /** Levels this language supports (e.g. ["L1", "L2"]). */
  levels: LevelId[];
  /** Shown next to unsupported levels, e.g. "L3 uses a generator: TypeScript/JavaScript only". */
  note?: string;
}

/**
 * A question's bridge.json: how the TypeScript tests call code in other languages. The platform reads only
 * `languages`; the rest is for the sandbox, so the whole object is stored and sent with each run.
 */
export interface BridgeConfig {
  version: number;
  languages: Partial<Record<Language, BridgeLanguage>>;
  [key: string]: unknown;
}

export interface QuestionProgress {
  status: QuestionStatus;
  bookmarked: boolean;
  notes: string;
  bestPassed: number;
  bestTotal: number;
  levels: LevelResult[];
  /** TypeScript draft (level mode: files prefixed "L1/", "L2/", ...). */
  draftFiles: FileMap | null;
  /** Drafts in the other languages, same shape as draftFiles. */
  langDrafts: Partial<Record<Language, FileMap>>;
  revealedAt: string | null;
  solvedAt: string | null;
  hintsUsed: number;
}

export interface QuestionDetail extends QuestionSummary {
  readme: string; // markdown
  starterFiles: FileMap; // the files the user edits (src/)
  testFiles: FileMap; // visible tests, read-only in the editor
  hasChecks: boolean; // bug-squash: hidden checks exist
  hasSolution: boolean;
  /** Languages this question can be solved in; always starts with "ts". */
  languages: Language[];
  /** Levels each non-TS language supports (level mode). A language missing here supports every level. */
  langLevels: Partial<Record<Language, LevelId[]>>;
  /** Optional note per non-TS language from bridge.json (e.g. why a level is TypeScript-only). */
  langNotes: Partial<Record<Language, string>>;
  /** Starter files of the non-TS languages (TS uses starterFiles). */
  langStarters: Partial<Record<Language, FileMap>>;
  /** The language the user last ran code in (any question), or null. */
  preferredLanguage: Language | null;
  progress: QuestionProgress;
  prev: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
}

export interface SolutionPayload {
  solutionMd: string;
  solutionFiles: FileMap;
  /** Language of solutionFiles. */
  language: Language;
  /** True when another language was asked for but only the TypeScript solution exists. */
  fallback: boolean;
}

// ─── Submissions ───────────────────────────────────────────────────────────

export type RunMode = 'run' | 'check'; // run = visible tests, check = tests + hidden checks (bug-squash)
export type SubmissionStatus = 'queued' | 'running' | 'passed' | 'failed' | 'error' | 'timeout';

export interface LevelResult {
  level: string; // "L1", "L2", "L3" or "Checks"
  title: string;
  passed: number;
  total: number;
}

export interface TestResult {
  name: string;
  level: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  error: string | null;
}

export interface SubmissionResult {
  status: Exclude<SubmissionStatus, 'queued' | 'running'>;
  passed: number;
  failed: number;
  total: number;
  levels: LevelResult[];
  tests: TestResult[];
  durationMs: number;
  error: string | null; // compile error, timeout, crash
  stdout: string; // captured console output (truncated)
}

export interface Submission extends Partial<Omit<SubmissionResult, 'status'>> {
  id: string;
  questionId: string;
  mode: RunMode;
  level: LevelId | null;
  language: Language;
  status: SubmissionStatus;
  createdAt: string;
  finishedAt: string | null;
  queuePosition?: number | null;
}

export interface SubmissionListItem {
  id: string;
  questionId: string;
  questionTitle: string;
  mode: RunMode;
  level: LevelId | null;
  language: Language;
  status: SubmissionStatus;
  passed: number | null;
  total: number | null;
  durationMs: number | null;
  createdAt: string;
}

/** Payload placed on the BullMQ "runs" queue. The worker never touches the database. */
export interface RunJobData {
  submissionId: string;
  questionId: string; // "sde/001-lru-cache"
  mode: RunMode;
  /** Language of `files`. */
  language: Language;
  files: FileMap; // the user's files (TS: src/ files; other languages: e.g. solution.py)
  /** Level mode: only tests under this level's describe block run. */
  level?: LevelId | null;
  /** The question's tests, from the database (every question, so editing tests needs no image rebuild). */
  tests: FileMap;
  /** Hidden checks, in check mode only. */
  checks?: FileMap;
  /** The question's bridge.json (how the tests call non-TS code), or null. */
  bridge: BridgeConfig | null;
}

export const LEVEL_IDS = ['L1', 'L2', 'L3'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

/** Tracks where each level is its own workspace (separate code, separate runs). */
export const LEVEL_MODE_TRACKS: readonly Track[] = ['dsa'];

/** "L2 · Linear time" -> "L2"; null for non-level titles. */
export function levelIdOf(title: string): LevelId | null {
  const m = /^(L[123])\b/.exec(title.trim());
  return (m?.[1] as LevelId | undefined) ?? null;
}

/** Level ids of a question, if it uses level mode. */
export function questionLevelIds(q: { track: Track; kind: QuestionKind; levels: string[] }): LevelId[] {
  if (q.kind !== 'code' || !LEVEL_MODE_TRACKS.includes(q.track)) return [];
  const ids = q.levels.map(levelIdOf).filter((x): x is LevelId => x !== null);
  return ids.length >= 2 ? ids : [];
}

export const RUN_QUEUE = 'runs';
export const NOTIFY_QUEUE = 'notifications';
export const MAX_FILE_BYTES = 200_000;
export const MAX_TOTAL_BYTES = 500_000;

// ─── Users and auth ────────────────────────────────────────────────────────

export type Role = 'user' | 'admin';

export interface ReminderPrefs {
  emailTodoReminders: boolean;
  inAppTodoReminders: boolean;
  dailyDigest: boolean;
  digestHour: number; // 0..23 in the user's timezone
  streakWarning: boolean;
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  emailTodoReminders: true,
  inAppTodoReminders: true,
  dailyDigest: false,
  digestHour: 8,
  streakWarning: true,
};

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
  timezone: string;
  reminderPrefs: ReminderPrefs;
  hasPassword: boolean;
  googleLinked: boolean;
  /** Language the user last ran code in; the default for questions that support it. */
  preferredLanguage: Language | null;
  createdAt: string;
}

// ─── Progress / submissions input ──────────────────────────────────────────

// ─── Todos / calendar ──────────────────────────────────────────────────────

export type Repeat = 'none' | 'daily' | 'weekly';

export interface Todo {
  id: string;
  title: string;
  notes: string;
  questionId: string | null;
  questionTitle: string | null;
  dueAt: string; // ISO
  allDay: boolean;
  remindAt: string | null; // ISO
  repeat: Repeat;
  color: TodoColor;
  doneAt: string | null;
  createdAt: string;
}

export const TODO_COLORS = ['blue', 'green', 'amber', 'red', 'violet', 'slate'] as const;
export type TodoColor = (typeof TODO_COLORS)[number];

// ─── Notifications ─────────────────────────────────────────────────────────

export interface AppNotification {
  id: string;
  type: 'todo_reminder' | 'run_finished' | 'digest' | 'streak' | 'system';
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Server-sent events on GET /api/stream */
export type StreamEvent =
  | { type: 'notification'; notification: AppNotification }
  | { type: 'submission'; submission: Submission }
  | { type: 'ping' };

// ─── Stats ─────────────────────────────────────────────────────────────────

export interface TrackProgress {
  track: Track;
  total: number;
  solved: number;
  attempted: number;
}

export interface DashboardStats {
  streak: number; // consecutive days with activity, ending today or yesterday
  longestStreak: number;
  solvedTotal: number;
  attemptedTotal: number;
  runsToday: number;
  tracks: TrackProgress[];
  heatmap: { date: string; count: number }[]; // last 365 days, YYYY-MM-DD in user's tz
  recent: SubmissionListItem[];
  continue: QuestionSummary | null; // last question the user worked on and didn't solve
  todayTodos: Todo[];
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  solved: number;
  streak: number;
  runsThisWeek: number;
  hintsUsed: number;
  isMe: boolean;
}

// ─── Admin ─────────────────────────────────────────────────────────────────

export interface Invite {
  id: string;
  code: string;
  email: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedByName: string | null;
  link: string;
  /** Set when the invite was emailed. */
  emailedAt: string | null;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
  solved: number;
  submissions: number;
  lastActiveAt: string | null;
  createdAt: string;
  disabled: boolean;
}

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  workers: number;
}

// ─── Events (activity tracking) ────────────────────────────────────────────

// ─── API errors ────────────────────────────────────────────────────────────

export interface ApiError {
  statusCode: number;
  message: string;
  issues?: { path: string; message: string }[];
}

// ─── Authoring (community questions) ───────────────────────────────────────

export type AuthoredStatus = 'draft' | 'published';

export interface VerifyReport {
  ok: boolean; // solution passes everything AND the starter does not
  solution: SubmissionResult;
  starter: SubmissionResult;
  message: string;
  verifiedAt: string;
}

export interface AuthoredQuestion {
  id: string;
  track: Track;
  slug: string;
  title: string;
  topic: string | null;
  section: string | null;
  kind: QuestionKind;
  readme: string;
  starterFiles: FileMap;
  testFiles: FileMap;
  checkFiles: FileMap; // hidden checks (bug-squash style); never shown to solvers
  solutionMd: string;
  solutionFiles: FileMap;
  status: AuthoredStatus;
  authorId: string;
  authorName: string;
  verified: boolean; // a passing VerifyReport exists for the current content
  lastVerify: VerifyReport | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthoredQuestionListItem {
  id: string;
  track: Track;
  title: string;
  kind: QuestionKind;
  status: AuthoredStatus;
  verified: boolean;
  authorName: string;
  updatedAt: string;
}

/** Starter template shown when a user starts a new code question. */
export const NEW_QUESTION_TEMPLATE = {
  readme: `# My question

**Topic:** data structures

Describe the problem in a few sentences. The solver writes code in \`src/index.ts\`.

## L1 · The basics

What the simplest version must do, with an example.

## L2 · A harder requirement

## L3 · The production-grade version
`,
  starter: `export function solve(input: number[]): number {
  throw new Error('TODO');
}
`,
  tests: `import { describe, it, expect } from 'vitest';
import { solve } from '../src/index';

describe('L1 · The basics', () => {
  it('works on a small input', () => {
    expect(solve([1, 2, 3])).toBe(6);
  });
});

describe('L2 · A harder requirement', () => {
  it('handles an empty array', () => {
    expect(solve([])).toBe(0);
  });
});

describe('L3 · The production-grade version', () => {
  it('is fast on a large input', () => {
    const big = Array.from({ length: 1_000_000 }, (_, i) => i % 10);
    const t0 = performance.now();
    expect(solve(big)).toBe(4_500_000);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
`,
  solution: `export function solve(input: number[]): number {
  let sum = 0;
  for (const n of input) sum += n;
  return sum;
}
`,
  solutionMd: `# Solution

## Approach

## Why interviewers ask this

## Complexity
`,
};

// ─── AI assistant ──────────────────────────────────────────────────────────

/**
 * chat      study questions (optionally about the current page)
 * hint      step 1..3 nudge for a question (never the full solution)
 * debug     why a failed run fails (points at the cause, no rewrite)
 * review    feedback after a passing run: complexity, edge cases, follow-ups
 * interview AI plays the HLD interviewer
 * feedback  feedback on a behavioural (STAR) answer
 */
export const AI_MODES = ['chat', 'hint', 'debug', 'review', 'interview', 'feedback'] as const;
export type AiMode = (typeof AI_MODES)[number];
export const AI_MAX_MESSAGE = 4000; // characters a user can send in one message

export interface AiStatus {
  enabled: boolean;
  provider: 'bedrock' | 'openai' | 'gemini' | 'mock' | null;
  model: string | null;
  dailyLimit: number;
  usedToday: number;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: AiMode;
  content: string;
  createdAt: string;
}

export interface AiThread {
  threadId: string | null;
  scope: string; // "general" or a question id
  messages: AiMessage[];
}

/** Streamed from POST /api/ai/chat as server-sent events. */
export type AiStreamEvent =
  | { type: 'start'; threadId: string; userMessage: AiMessage }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: AiMessage; usedToday: number; dailyLimit: number }
  | { type: 'error'; message: string };

export interface AiUsageRow {
  userId: string;
  name: string;
  email: string;
  messagesToday: number;
  messages7d: number;
  tokensIn7d: number;
  tokensOut7d: number;
  estCost7d: number; // USD
}

// ── Mock interviews (voice or text, with Kimi or any configured model as the interviewer) ──────────

export const INTERVIEW_KINDS = ['coding', 'system_design', 'behavioral', 'custom'] as const;
export type InterviewKind = (typeof INTERVIEW_KINDS)[number];
/** Tracks each kind draws its questions from. */
export const INTERVIEW_TRACKS: Record<InterviewKind, readonly Track[]> = {
  coding: ['dsa', 'sde', 'ai'],
  system_design: ['hld'],
  behavioral: ['behavioral'],
  custom: [], // built from the candidate's resume (and job description), not the question bank
};
export const INTERVIEW_DURATIONS = [15, 30, 45] as const;
export const INTERVIEW_VERDICTS = ['strong_hire', 'hire', 'lean_hire', 'lean_no', 'no_hire'] as const;
export type InterviewVerdict = (typeof INTERVIEW_VERDICTS)[number];
export type InterviewStatus = 'active' | 'completed' | 'abandoned';

export interface InterviewTurn {
  id: string;
  role: 'interviewer' | 'candidate';
  content: string;
  createdAt: string;
}

export interface InterviewReport {
  verdict: InterviewVerdict;
  /** 1-5. */
  overall: number;
  summary: string;
  dimensions: { name: string; score: number; comment: string }[];
  strengths: string[];
  improvements: string[];
  /** Concrete things to practise next. */
  nextSteps: string[];
}

export interface InterviewSummary {
  id: string;
  kind: InterviewKind;
  questionId: string | null;
  questionTitle: string;
  track: string | null;
  durationMin: number;
  voice: boolean;
  status: InterviewStatus;
  startedAt: string;
  endedAt: string | null;
  verdict: InterviewVerdict | null;
  overall: number | null;
  turns: number;
}

// ── Custom interviews: resume + job description ───────────────────────────────

export type CandidateDocKind = 'resume' | 'jd';

/** What the parser pulls out of a resume. Contact details are removed before parsing. */
export interface ResumeProfile {
  headline: string;
  yearsExperience: number | null;
  skills: string[];
  experience: { company: string; title: string; period: string; highlights: string[] }[];
  projects: { name: string; summary: string; tech: string[] }[];
  education: string[];
  certifications: string[];
}

/** What the parser pulls out of a job description. */
export interface JobProfile {
  title: string;
  company: string;
  seniority: string;
  mustHave: string[];
  niceToHave: string[];
  responsibilities: string[];
  techStack: string[];
}

export interface CandidateDoc {
  id: string;
  kind: CandidateDocKind;
  name: string;
  createdAt: string;
  chars: number;
  /** Emails, phone numbers and links removed before the text was stored or sent to the model. */
  redactions: number;
  parsed: ResumeProfile | JobProfile;
}

/** How a resume lines up with a job description (computed, no model call). */
export interface DocMatch {
  matched: string[];
  gaps: string[];
  /** Topics the interviewer should cover, most important first. */
  focusAreas: string[];
}

/** Stored on a custom interview, so it still works if the documents are deleted later. */
export interface InterviewBrief {
  resume: ResumeProfile;
  resumeName: string;
  jd: JobProfile | null;
  jdName: string | null;
  match: DocMatch | null;
}

export interface InterviewSession extends Omit<InterviewSummary, 'turns'> {
  /** Coding rounds: the language the candidate codes in. */
  language: Language;
  /** Custom interviews: the resume / JD summary the interviewer works from. */
  brief: InterviewBrief | null;
  /** Question slug, for loading the editor in coding rounds. */
  questionSlug: string | null;
  turns: InterviewTurn[];
  report: InterviewReport | null;
  maxTurns: number;
}

/** Streamed from POST /api/interviews/:id/turn. */
export type InterviewStreamEvent =
  | { type: 'start'; candidate: InterviewTurn | null }
  | { type: 'delta'; text: string }
  | { type: 'done'; turn: InterviewTurn; ended: boolean }
  | { type: 'error'; message: string };

/** Kokoro voices offered for the interviewer (run in the browser). */
export const INTERVIEW_VOICES = [
  { id: 'af_heart', label: 'Heart (US, female)' },
  { id: 'af_bella', label: 'Bella (US, female)' },
  { id: 'am_michael', label: 'Michael (US, male)' },
  { id: 'am_fenrir', label: 'Fenrir (US, male)' },
  { id: 'bf_emma', label: 'Emma (UK, female)' },
  { id: 'bm_george', label: 'George (UK, male)' },
] as const;
export type InterviewVoiceId = (typeof INTERVIEW_VOICES)[number]['id'];

/** Admin → Interview settings. Stored in the database; changes apply without a restart. */
export interface InterviewSettings {
  enabled: boolean;
  kinds: InterviewKind[];
  durations: number[];
  defaultDuration: number;
  dailyLimit: number;
  maxTurns: number;
  perMinute: number;
  /** Bedrock/OpenAI/Gemini model id for the interviewer; empty = the provider's default for interviews. */
  model: string;
  replyTokens: number;
  reportTokens: number;
  voiceEnabled: boolean;
  defaultVoice: InterviewVoiceId;
  speechRate: number;
  /** How long a pause (ms) ends the candidate's answer when auto-send is on. */
  autoSendMs: number;
  interviewerNames: Record<InterviewKind, string>;
  /** Extra instructions appended to the interviewer prompt (company style, focus areas). */
  extraInstructions: string;
  /**
   * Where speech runs: "auto" = our Kokoro + Whisper server, falling back to AWS (Polly + Transcribe);
   * "local" = our server only; "aws" = AWS only.
   */
  speechProvider: 'auto' | 'local' | 'aws';
  /** How long to wait for our speech server before falling back (ms). */
  speechTimeoutMs: number;
  /** Polly voice quality for the fallback. */
  pollyEngine: 'neural' | 'generative';
}

/** Admin → Interview: health of each speech path. */
export interface SpeechHealth {
  provider: InterviewSettings['speechProvider'];
  local: { configured: boolean; ok: boolean; tts?: string; stt?: string; ms?: number; error?: string };
  aws: { configured: boolean; region: string };
  /** The local server failed recently, so it's skipped until this time (ISO). */
  localSkippedUntil: string | null;
}
