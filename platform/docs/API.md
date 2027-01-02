# API contract

All types live in `packages/shared/src/index.ts` (`@qbank/shared`). This file lists the endpoints.

- Base path: `/api`. Locally the web dev server proxies `/api` to `http://localhost:4000`.
- Auth: an httpOnly session cookie (`qb_sid`) set by login and signup. Send requests with `credentials: 'include'`.
- **CSRF:** every request that isn't GET must send the header `X-Requested-With: qbank`. The API rejects it with 403 otherwise.
- Bodies and responses are JSON. Errors look like `ApiError`: `{ statusCode, message, issues? }`.
- 401 means not logged in, 403 means forbidden (not an admin, account disabled, or failed CSRF check), and 429 means rate limited (look for a `Retry-After` header).

## Auth

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/auth/me` | | `{ user: User \| null }` |
| GET | `/auth/config` | | `{ google: boolean, inviteOnly: boolean }` |
| GET | `/auth/invite/:code` | | `{ valid: boolean, email: string \| null }` |
| POST | `/auth/signup` | `SignupSchema` | `{ user: User }`. Also sends a verification email. |
| POST | `/auth/login` | `LoginSchema` | `{ user: User }` |
| POST | `/auth/logout` | | `{ ok: true }` |
| POST | `/auth/verify-email` | `{ token }` | `{ ok: true }` |
| POST | `/auth/resend-verification` | | `{ ok: true }` |
| POST | `/auth/forgot-password` | `{ email }` | `{ ok: true }`, whether or not the email exists |
| POST | `/auth/reset-password` | `{ token, password }` | `{ ok: true }` |
| GET | `/auth/google?invite=CODE` | | Redirects to Google. The callback redirects to `/dashboard` or to `/login?error=...` |
| PATCH | `/me` | `UpdateProfileSchema` | `{ user: User }` |
| POST | `/me/password` | `ChangePasswordSchema` | `{ ok: true }` |

The emails link to `/verify-email?token=...` and `/reset-password?token=...` on the web app.

## Content

| Method | Path | Response |
| --- | --- | --- |
| GET | `/tracks` | `{ tracks: (TrackInfo & TrackProgress & { sections: string[] })[] }` |
| GET | `/questions?track=sde&q=lru&status=solved\|attempted\|todo&bookmarked=1&section=Caching` | `{ questions: QuestionSummary[] }`, sorted by number |
| GET | `/questions/:track/:slug` | `QuestionDetail` |
| GET | `/questions/:track/:slug/solution?language=python` | `SolutionPayload` `{ solutionMd, solutionFiles, language, fallback }`: the solution in `language` if the question has one, else the TypeScript one with `fallback: true`. Records the reveal. |
| PUT | `/questions/:track/:slug/draft` | body `{ files: FileMap \| null, language?: Language }` → `{ ok: true }`. Autosave the editor (debounce it); `null` clears that language's draft. 400 if the question doesn't support the language or a file name doesn't fit it. |
| PATCH | `/questions/:track/:slug/progress` | body `UpdateProgressSchema` → `QuestionProgress` |

A question id is `track/slug`, for example `sde/001-lru-cache`. Web routes should use `/q/:track/:slug`.

**Code questions** (`kind: 'code'`):
- `starterFiles` is `{ "index.ts": "..." }`.
- `testFiles` is `{ "index.test.ts": "..." }`; tests import from `'../src/index'`.
- **Bug Squash** (`kind: 'bugsquash'`) has several starter files (`index.ts`, `ledger.ts`, ...) and `hasChecks: true`. The test files may include helpers.

**Reading questions** (`kind: 'reading'`) have only `readme`, which contains `<details><summary>` blocks. They're marked solved by hand: `PATCH progress { status: 'solved' }`.

### Languages

`Language` is `'ts' | 'js' | 'python' | 'java' | 'cpp'` (`LANGUAGES` in `@qbank/shared`, with `LANGUAGE_LABELS` and `LANGUAGE_MONACO_IDS`). `QuestionDetail` adds:

- `languages: Language[]`: always starts with `'ts'`; the others come from the question folder (see ARCHITECTURE.md).
- `langLevels: { [lang]: LevelId[] }` and `langNotes: { [lang]: string }`: which levels a non-TS language supports, and why not (from `bridge.json`). A language missing from `langLevels` supports every level.
- `langStarters: { [lang]: FileMap }`: starter files of the non-TS languages (`index.js`, `solution.py`, `Solution.java`, `solution.cpp`); TS uses `starterFiles`.
- `progress.langDrafts: { [lang]: FileMap }`: drafts in the other languages (TS stays in `progress.draftFiles`). Level mode prefixes files with the level (`L1/solution.py`), as for TS.
- `preferredLanguage`: the language of the user's last run (also on `User`).

File names per language: ts `*.ts`, js `*.js`, python `*.py`, java `*.java`, cpp `*.cpp`, `*.h`, `*.hpp`; no `..`, no absolute paths.

## Submissions (running code)

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/submissions` | `{ questionId, mode: 'run' \| 'check', files, level?, language? }` (`language` defaults to `'ts'`) | `Submission` with `status: 'queued'` and `queuePosition`. 400 for a language the question doesn't support, a level that language doesn't support, or file names that don't fit the language. The run's language is stored (`Submission.language`, `SubmissionListItem.language`) and becomes the user's `preferredLanguage`. |
| GET | `/submissions/:id` | | `Submission` |
| GET | `/submissions?questionId=sde/001-lru-cache&limit=20` | | `{ submissions: SubmissionListItem[] }`. Without `questionId` it returns all of the user's submissions. |

- `mode: 'check'` runs the tests plus the hidden checks (Bug Squash only).
- A submission moves from `queued` to `running`, then to `passed`, `failed`, `error` or `timeout`.
- The SSE stream pushes `{ type: 'submission', submission }` on every change. Also poll `GET /submissions/:id` every 1.5 seconds as a fallback until the status is final.
- `levels` lists the results for L1, L2, L3 and (for checks) `Checks`. `tests` has one entry per test, with the error message for failures.
- `error` is set for compile errors, timeouts and crashes. `stdout` holds console output.
- Users get 12 runs per minute, after which they get a 429.

## Stats

| Method | Path | Response |
| --- | --- | --- |
| GET | `/stats/dashboard` | `DashboardStats` |
| GET | `/leaderboard` | `{ entries: LeaderboardEntry[] }` |
| GET | `/submissions?limit=50` | Recent activity |

## Todos and calendar

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/todos?from=ISO&to=ISO` | | `{ todos: Todo[] }` with `dueAt` in [from, to) |
| POST | `/todos` | `CreateTodoSchema` | `Todo` |
| PATCH | `/todos/:id` | `UpdateTodoSchema` (`done: true/false`) | `Todo`. Completing a repeating todo creates the next one. |
| DELETE | `/todos/:id` | | `{ ok: true }` |
| POST | `/todos/study-plan` | `{ startDate: 'YYYY-MM-DD', remindHour }` | `{ created: number }`. Fills the calendar with the 12-week plan. |

`remindAt` sends an in-app notification and/or an email, depending on the user's `reminderPrefs`.

## Notifications

| Method | Path | Response |
| --- | --- | --- |
| GET | `/notifications?limit=30` | `{ notifications: AppNotification[], unread: number }` |
| POST | `/notifications/:id/read` | `{ ok: true }` |
| POST | `/notifications/read-all` | `{ ok: true }` |
| GET | `/stream` | Server-sent events (`text/event-stream`). Each `data:` is a JSON `StreamEvent`. Use `new EventSource('/api/stream', { withCredentials: true })`. |

## Activity tracking

`POST /events` with `{ events: [{ type, questionId?, payload? }] }` returns 204.
- Send `page_view` on route change.
- Send `question_open` when a question page opens.
- Send `question_time` with `payload.seconds` when the user leaves the page, counting only the time the tab was visible.
- Batch the events and flush them every 10 seconds and on `pagehide` (use `fetch(..., { keepalive: true })`).

## Admin (role `admin`)

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/admin/invites` | | `{ invites: Invite[] }` |
| POST | `/admin/invites` | `{ email?, days?, sendEmail?, name?, note? }` | `Invite`. `link` is the full signup URL. With `sendEmail: true` (needs `email`) the link is emailed and `emailedAt` is set. |
| POST | `/admin/invites/:id/send` | | `{ ok, emailedAt }`. Emails (or re-emails) an unused invite that has an email address. |
| DELETE | `/admin/invites/:id` | | `{ ok: true }` |
| GET | `/admin/users` | | `{ users: AdminUser[] }` |
| PATCH | `/admin/users/:id` | `{ disabled?, role? }` | `{ ok: true }` |
| GET | `/admin/queue` | | `QueueStats` |
| POST | `/admin/content/sync` | | `{ added, updated, archived, total }` |

## Authoring: create your own questions

Any logged-in user can create questions. Admins see and manage everyone's.

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/authoring/questions` | | `{ questions: AuthoredQuestionListItem[] }`: mine; admins get all |
| GET | `/authoring/template` | | `NEW_QUESTION_TEMPLATE` (also exported from shared) |
| POST | `/authoring/questions` | `AuthoredQuestionSchema` | `AuthoredQuestion` (status `draft`) |
| GET | `/authoring/questions/:track/:slug` | | `AuthoredQuestion` (includes solution and hidden checks; author or admin only) |
| PATCH | `/authoring/questions/:track/:slug` | `UpdateAuthoredQuestionSchema` | `AuthoredQuestion`. Any content change clears `verified`. |
| POST | `/authoring/questions/:track/:slug/verify` | | `VerifyReport`. Takes 2 to 10 s: runs the reference solution (must pass everything) and the starter (must not pass) in the sandbox. Code tracks only. |
| POST | `/authoring/questions/:track/:slug/publish` | | `AuthoredQuestion`. Code questions need `verified: true`; reading questions don't. |
| POST | `/authoring/questions/:track/:slug/unpublish` | | `AuthoredQuestion` |
| DELETE | `/authoring/questions/:track/:slug` | | `{ ok: true }` |
| GET | `/authoring/questions/:track/:slug/export` | | `{ folder: string, files: Record<path, content> }` in the practice/ Git layout (README.md, src/, tests/, solution/, SOLUTION.md), for adding the question to Git permanently |

- Code tracks need at least one starter file, one test file and one solution file.
- Tests import from `'../src/index'` and name their describe blocks `L1 · ...`, `L2 · ...` and `L3 · ...` so the results group by level.
- Published community questions appear in their track's normal list, with `source: 'community'` and `authorName`. Their `section` defaults to "Community".

## Mock interviews

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/interviews/config` | | What the lobby needs: `enabled`, `kinds`, `durations`, `defaultDuration`, `dailyLimit`, `usedToday`, voice defaults, `autoSendMs`, `interviewerNames`, `model` |
| GET | `/interviews` | | `InterviewSummary[]`: your last 50 |
| POST | `/interviews` | `StartInterviewSchema`: `{ kind, track?, questionId?, durationMin, voice, resumeId?, jdId?, language? }` (coding rounds: falls back to `'ts'` if the question doesn't support `language`; `InterviewSession.language`) (`kind: 'custom'` needs `resumeId`) | `InterviewSession`. A random question of the right kind when `questionId` is null. 429 past the daily limit. |
| GET | `/interviews/:id` | | `InterviewSession` (turns, report, `questionSlug` for the coding editor). Owner only. |
| POST | `/interviews/:id/turn` | `InterviewTurnSchema`: `{ message, files?, run?, language? }` (coding: switching language is stored and the interviewer is told) | Server-sent events: `start` (the saved candidate turn), `delta`, `done` (`{ turn, ended }`), `error`. `message: ''` opens the interview, or retries a reply that failed. `ended: true` means the interviewer wrapped up. |
| POST | `/interviews/:id/end` | `{ files?, language? }` | `InterviewSession` with `report` (status `completed`), or status `abandoned` with fewer than two answers |
| DELETE | `/interviews/:id` | | `{ ok: true }` |
| GET | `/interviews/docs` | | Your saved resumes and job descriptions: `CandidateDoc[]` (parsed profile, no raw text) |
| POST | `/interviews/docs` | `CreateDocSchema`: `{ kind: 'resume' \| 'jd', name, text }` | `CandidateDoc`. Pasted text; contact details removed, then parsed by the model. 10 a minute, 30 saved per person. |
| POST | `/interviews/docs/upload?kind=resume&name=cv.pdf` | Raw file body (PDF, DOCX or text, ≤ 5 MB) | `CandidateDoc`. Scanned (image-only) PDFs are rejected with a hint. |
| GET | `/interviews/docs/match?resumeId=&jdId=` | | `DocMatch`: `matched`, `gaps` (must-haves not shown on the resume), `focusAreas`. Keyword matching, no model call. |
| DELETE | `/interviews/docs/:id` | | `{ ok: true }`. Interviews that used it keep their brief. |
| POST | `/interviews/speech/tts` | `{ text (≤600), voice, speed }` | Audio for one sentence: `audio/wav` (Kokoro) or `audio/mpeg` (Polly). Header `X-Speech-Engine`. 150 a minute. |
| POST | `/interviews/speech/stt` | Raw body, `Content-Type: audio/wav` (16 kHz mono 16-bit, up to 6 MB) | `{ text, engine }` (`whisper` or `transcribe`). 60 a minute. |
| GET | `/interviews/admin/speech` | | Admin. `SpeechHealth`: our server up or down (and its models), AWS credentials, and whether the server is being skipped after a failure. |
| GET | `/interviews/settings` | | Admin. `{ value: InterviewSettings, defaults }` |
| PUT | `/interviews/settings` | `InterviewSettingsSchema` | Admin. Saved in `app_settings`; applies without a restart. |
| POST | `/interviews/settings/reset` | | Admin. Back to the defaults (from `.env`). |
| GET | `/interviews/admin/stats` | | Admin. Interviews in the last 7 days by kind and status, the provider and default model. |

- The interviewer's replies are short plain sentences (they may be read aloud); text inside `<data>` blocks (question, code, notes, test run) is treated as material, never instructions.
- Speech runs on the server: `speechProvider` in the settings is `auto` (our speech server, then AWS), `local` or `aws`. After a failure, the API skips our server for 30 s so each sentence doesn't wait for a timeout.

## Health

`GET /health` returns `{ ok: true, db: true, redis: true }`.
