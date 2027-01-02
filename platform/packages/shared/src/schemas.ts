// zod schemas (validation). Imported by the API; the web app imports them only where it validates.
import { z } from 'zod';
import { LANGUAGES, TRACKS, TODO_COLORS, MAX_FILE_BYTES, MAX_TOTAL_BYTES, LEVEL_IDS, AI_MODES, AI_MAX_MESSAGE, INTERVIEW_KINDS, INTERVIEW_VOICES } from './constants.js';

const email = z.string().trim().toLowerCase().email().max(200);
const password = z.string().min(8, 'Use at least 8 characters').max(200);

export const SignupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password,
  inviteCode: z.string().trim().min(4).max(64),
  timezone: z.string().max(64).optional(),
});
export type SignupInput = z.infer<typeof SignupSchema>;

export const LoginSchema = z.object({ email, password: z.string().min(1).max(200) });
export type LoginInput = z.infer<typeof LoginSchema>;

export const ForgotPasswordSchema = z.object({ email });
export const ResetPasswordSchema = z.object({ token: z.string().min(10).max(200), password });
export const VerifyEmailSchema = z.object({ token: z.string().min(10).max(200) });
export const ChangePasswordSchema = z.object({ currentPassword: z.string().max(200).optional(), newPassword: password });

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().max(64).optional(),
  reminderPrefs: z
    .object({
      emailTodoReminders: z.boolean(),
      inAppTodoReminders: z.boolean(),
      dailyDigest: z.boolean(),
      digestHour: z.number().int().min(0).max(23),
      streakWarning: z.boolean(),
    })
    .partial()
    .optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

// Any supported language's extension; the API then checks the names against the run's language.
export const FileMapSchema = z
  .record(z.string().regex(/^[A-Za-z0-9_\-./]+\.(ts|js|py|java|cpp|h|hpp)$/, 'Unsupported file name').max(120), z.string().max(MAX_FILE_BYTES))
  .refine((f) => Object.keys(f).length > 0 && Object.keys(f).length <= 30, 'Between 1 and 30 files')
  .refine((f) => Object.keys(f).every((p) => !p.includes('..') && !p.startsWith('/')), 'Invalid path')
  .refine((f) => Object.values(f).reduce((n, s) => n + s.length, 0) <= MAX_TOTAL_BYTES, 'Code too large');

export const CreateSubmissionSchema = z.object({
  questionId: z.string().max(120),
  mode: z.enum(['run', 'check']).default('run'),
  files: FileMapSchema,
  /** Level mode: run only this level's tests (describe blocks named "L1 · …"). */
  level: z.enum(LEVEL_IDS).nullable().default(null),
  /** Language of `files`; the question must support it. */
  language: z.enum(LANGUAGES).default('ts'),
});
export type CreateSubmissionInput = z.infer<typeof CreateSubmissionSchema>;

export const SaveDraftSchema = z.object({ files: FileMapSchema.nullable(), language: z.enum(LANGUAGES).default('ts') });
export const UpdateProgressSchema = z.object({
  bookmarked: z.boolean().optional(),
  notes: z.string().max(20_000).optional(),
  status: z.enum(['attempted', 'solved']).nullable().optional(), // reading tracks mark solved by hand
});

// Field rules without defaults: in Zod 4, .partial() still applies .default(), so update
// schemas must be built from these, or a PATCH would reset fields it didn't mention.
const todoFields = {
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000),
  questionId: z.string().max(120).nullable(),
  dueAt: z.string().datetime({ offset: true }),
  allDay: z.boolean(),
  remindAt: z.string().datetime({ offset: true }).nullable(),
  repeat: z.enum(['none', 'daily', 'weekly']),
  color: z.enum(TODO_COLORS),
};
export const CreateTodoSchema = z.object({
  ...todoFields,
  notes: todoFields.notes.default(''),
  questionId: todoFields.questionId.default(null),
  allDay: todoFields.allDay.default(false),
  remindAt: todoFields.remindAt.default(null),
  repeat: todoFields.repeat.default('none'),
  color: todoFields.color.default('blue'),
});
export type CreateTodoInput = z.input<typeof CreateTodoSchema>;
export const UpdateTodoSchema = z.object(todoFields).partial().extend({ done: z.boolean().optional() });
export type UpdateTodoInput = z.input<typeof UpdateTodoSchema>;

export const StudyPlanSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remindHour: z.number().int().min(0).max(23).nullable().default(9),
});

export const CreateInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().nullable().default(null),
  days: z.number().int().min(1).max(60).default(14),
  /** Email the invite link to `email` right away. */
  sendEmail: z.boolean().default(false),
  /** Friend's name and a personal note, used in the invite email. */
  name: z.string().trim().max(80).nullable().default(null),
  note: z.string().trim().max(500).nullable().default(null),
});

export const TrackEventSchema = z.object({
  events: z
    .array(
      z.object({
        type: z.enum(['page_view', 'question_open', 'question_time', 'solution_reveal', 'hint_open', 'search']),
        questionId: z.string().max(120).nullable().optional(),
        payload: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(50),
});

const fileMap = z
  .record(z.string().regex(/^[A-Za-z0-9_\-./]+\.ts$/).max(120), z.string().max(MAX_FILE_BYTES))
  .refine((f) => Object.keys(f).length <= 30, 'At most 30 files')
  .refine((f) => Object.keys(f).every((p) => !p.includes('..') && !p.startsWith('/')), 'Invalid path');

const authoredFields = {
  title: z.string().trim().min(3).max(120),
  topic: z.string().trim().max(120).nullable(),
  section: z.string().trim().max(80).nullable(),
  readme: z.string().min(20).max(100_000),
  starterFiles: fileMap,
  testFiles: fileMap,
  checkFiles: fileMap,
  solutionMd: z.string().max(100_000),
  solutionFiles: fileMap,
};

export const AuthoredQuestionSchema = z.object({
  track: z.enum(TRACKS),
  ...authoredFields,
  topic: authoredFields.topic.default(null),
  section: authoredFields.section.default(null),
  starterFiles: fileMap.default({}),
  testFiles: fileMap.default({}),
  checkFiles: fileMap.default({}),
  solutionMd: authoredFields.solutionMd.default(''),
  solutionFiles: fileMap.default({}),
});
export type AuthoredQuestionInput = z.input<typeof AuthoredQuestionSchema>;
// No defaults here (see the note on todoFields).
export const UpdateAuthoredQuestionSchema = z.object(authoredFields).partial();

export const AiChatSchema = z.object({
  mode: z.enum(AI_MODES).default('chat'),
  /** "general" or a question id; picks the conversation. */
  questionId: z.string().max(120).nullable().default(null),
  level: z.enum(LEVEL_IDS).nullable().default(null),
  message: z.string().trim().max(AI_MAX_MESSAGE).default(''),
  /** hint: which rung of the ladder (1 = direction, 2 = key idea, 3 = pseudocode). */
  hintStep: z.number().int().min(1).max(3).default(1),
  /** debug / review: the run to talk about. */
  submissionId: z.string().uuid().nullable().default(null),
  /** The language the user is coding in (debug / review use the run's own language). */
  language: z.enum(LANGUAGES).nullable().default(null),
  /** chat / hint: the code in the editor right now (optional, capped). */
  files: z
    .record(z.string().max(120), z.string().max(30_000))
    .refine((f) => Object.keys(f).length <= 10, 'At most 10 files')
    .nullable()
    .default(null),
});
export type AiChatInput = z.input<typeof AiChatSchema>;

export const StartInterviewSchema = z.object({
  kind: z.enum(INTERVIEW_KINDS),
  /** Coding rounds: which track to draw from. Ignored for the other kinds. */
  track: z.enum(TRACKS).nullable().default(null),
  /** A specific question, or null for a random one. */
  questionId: z.string().max(120).nullable().default(null),
  durationMin: z.number().int().min(10).max(60).default(30),
  voice: z.boolean().default(true),
  /** Custom interviews: the parsed resume (required) and job description (optional). */
  resumeId: z.string().uuid().nullable().default(null),
  jdId: z.string().uuid().nullable().default(null),
  /** Coding rounds: the language the candidate will code in (can change during the round). */
  language: z.enum(LANGUAGES).default('ts'),
});
export type StartInterviewInput = z.input<typeof StartInterviewSchema>;

export const InterviewTurnSchema = z.object({
  /** What the candidate said (transcribed) or typed. Empty only for the opening turn. */
  message: z.string().trim().max(AI_MAX_MESSAGE).default(''),
  /** Coding rounds: the editor contents; system design: the notes pad. */
  files: z
    .record(z.string().max(120), z.string().max(30_000))
    .refine((f) => Object.keys(f).length <= 10, 'At most 10 files')
    .nullable()
    .default(null),
  /** Coding rounds: the latest test run, summarised by the client. */
  run: z.string().max(4000).nullable().default(null),
  /** Coding rounds: the language in the editor now. */
  language: z.enum(LANGUAGES).nullable().default(null),
});
export type InterviewTurnInput = z.input<typeof InterviewTurnSchema>;

const name = z.string().trim().min(1).max(30);
export const InterviewSettingsSchema = z
  .object({
    enabled: z.boolean(),
    kinds: z.array(z.enum(INTERVIEW_KINDS)).min(1, 'Keep at least one interview type').max(INTERVIEW_KINDS.length),
    durations: z.array(z.number().int().min(5).max(90)).min(1).max(6),
    defaultDuration: z.number().int().min(5).max(90),
    dailyLimit: z.number().int().min(1).max(100),
    maxTurns: z.number().int().min(10).max(300),
    perMinute: z.number().int().min(1).max(120),
    model: z.string().trim().max(200),
    replyTokens: z.number().int().min(200).max(32_000),
    reportTokens: z.number().int().min(1000).max(64_000),
    voiceEnabled: z.boolean(),
    defaultVoice: z.enum(INTERVIEW_VOICES.map((v) => v.id) as [string, ...string[]]),
    speechRate: z.number().min(0.7).max(1.4),
    autoSendMs: z.number().int().min(800).max(10_000),
    interviewerNames: z.object({ coding: name, system_design: name, behavioral: name, custom: name }),
    extraInstructions: z.string().max(2000),
    speechProvider: z.enum(['auto', 'local', 'aws']),
    speechTimeoutMs: z.number().int().min(1000).max(30_000),
    pollyEngine: z.enum(['neural', 'generative']),
  })
  .refine((s) => s.durations.includes(s.defaultDuration), { message: 'The default length must be one of the lengths offered', path: ['defaultDuration'] });

export const SpeechTtsSchema = z.object({
  text: z.string().trim().min(1).max(600),
  voice: z.enum(INTERVIEW_VOICES.map((v) => v.id) as [string, ...string[]]).default('af_heart'),
  speed: z.number().min(0.5).max(2).default(1),
});
export type SpeechTtsInput = z.input<typeof SpeechTtsSchema>;

/** A resume or job description given as text (pasted, or after a file upload). */
export const CreateDocSchema = z.object({
  kind: z.enum(['resume', 'jd']),
  name: z.string().trim().min(1).max(120),
  text: z.string().trim().min(80, 'That looks too short to parse.').max(60_000),
});
export type CreateDocInput = z.input<typeof CreateDocSchema>;
