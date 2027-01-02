# Architecture

```
Browser (React SPA)
   │ HTTPS, cookie session, SSE
   ▼
EC2 #1 app ─ Caddy ─► NestJS API ──► Redis: BullMQ queues, cache, sessions, rate limits, pub/sub
                         │                     ▲
                         │ private network     │ private network (Redis only)
                         ▼                     │
EC2 #2 db ─ PostgreSQL   EC2 #3 worker ─ Node + dockerode ─► one gVisor container per run
```

## Where data lives

| Data | Store | Notes |
| --- | --- | --- |
| Questions | **Git** (`practice/`), then synced to Postgres | The sync adds and updates; questions removed from Git are archived, not deleted. Tests and hidden checks are stored in the database and sent with every run (editing tests needs no sandbox rebuild); hidden checks never reach the browser. |
| Community questions | Postgres (`source = 'community'`) | TypeScript only. **Export** gives the Git layout. |
| Users, invites, email tokens | Postgres | Passwords use argon2id. Email tokens are stored as SHA-256 hashes, are single-use and expire. |
| Sessions | Redis `sess:<sha256>` | httpOnly cookie, 30-day sliding expiry. `usess:<user>` holds a user's sessions so they can all be revoked together. |
| Submissions, progress, todos, notifications | Postgres | |
| Activity events | Postgres `events`, **partitioned by month** | Heatmap, streaks, time on each question. A daily job creates next month's partition. |
| Cache | Redis | Track totals (10 min, cleared on sync), leaderboard (60 s) |
| Queues | Redis (BullMQ) | `runs`: worker sandbox jobs. `notifications`: delayed todo reminders, an hourly tick (digest and streak warning in each user's time zone), daily maintenance. |

No MongoDB: everything is relational, and JSONB covers the flexible parts (test results, settings, event payloads).

## Languages

A code question is always solvable in TypeScript (`src/`, `solution/`). Other languages come from optional files in the question folder, read by the sync (`apps/api/src/content/sync.ts`):

- `bridge.json`: `{ "version": 1, "languages": { "python": { "levels": ["L1", "L2"], "note": "…" }, … }, …sandbox fields }`. The platform reads only `languages`; the whole object is stored (`questions.bridge`) and sent with each run for the sandbox.
- `starters/`: `index.js` (js), `solution.py` (python), `Solution.java` (java), `solution.cpp` (cpp) → `questions.lang_starters`.
- `solutions/<lang>/`: reference solutions → `questions.lang_solutions` (served by the reveal endpoint only).

Supported languages (`questions.languages`) = `ts` + the `bridge.json` languages that have a starter; `questions.lang_levels` holds each one's levels. All of it is in the content hash, so a change re-syncs. Which tracks offer which languages comes only from these files (today: dsa → ts/js/python/java/cpp, ai → ts/js/python). The tests stay TypeScript; the sandbox bridges them to the learner's language (how it works, what crosses it, its limits and how to regenerate the content: [`sandbox/bridge/README.md`](../sandbox/bridge/README.md)). Drafts are per language (`progress.draft_files` for TS, `progress.lang_drafts` for the rest), `submissions.language` records each run's language and `users.preferred_language` the last one used. The AI assistant and the mock interviewer are told the learner's language and see their code in it.

## How a run works

1. The browser sends `POST /api/submissions` with its files and language. The API checks the rate limit (12 a minute, at most 3 pending), the language, level and file names, inserts a `queued` row, adds a job with `jobId = submission id`, and saves the draft. The job (`RunJobData`) carries `language`, the files, the question's `tests` (and `checks` in check mode) from the database, and `bridge`.
2. The worker (which has **no database credentials**) takes the job and creates a container from `qbank-sandbox` with these settings:
   - `NetworkMode: none`
   - Read-only root filesystem, plus a 64 MB tmpfs for `/work` and `/tmp`
   - 512 MB memory, no swap, 1 CPU
   - Process limit 128, `CapDrop ALL`, `no-new-privileges`
   - A non-root user
   - `Runtime: runsc` (gVisor) in production
3. The code arrives as base64 chunks in `argv`. (A hijacked stdin through Docker Desktop's proxy sometimes truncated payloads.)
4. Inside the container, `runner.mjs` lays out `src/`, `tests/` and `checks/`, runs Vitest with a JSON reporter, captures `console.*` output, and prints one result line. The worker kills the container after 20 s and removes it in every case. A sweeper removes leftovers.
5. The job's return value is the result. Every API instance listens to `QueueEvents`, and an idempotent conditional `UPDATE ... WHERE status IN ('queued','running')` stores it once. Progress is updated: the best score per level, and `solved` once every test passes (for Bug Squash, the hidden checks must pass too).
6. The API publishes `{type:'submission'}` on Redis pub/sub, and the instance holding the user's SSE connection forwards it. The browser also polls as a fallback. `GET /submissions/:id` reconciles a missed event from the job state.

**Why the worker runs on the host and not in a container:** starting containers from inside a container means mounting the Docker socket, which is root on that machine either way. Keeping the worker as a plain systemd service, on its own instance with nothing else on it and no database access, makes that boundary explicit.

## How a voice interview works

```
browser (records + plays only)        API                                   speech server (apps/speech, CPU)
mic → loudness detector → 16 kHz WAV ─▶ POST /interviews/speech/stt ─▶ faster-whisper small.en (int8) ─▶ text
                                        │   └─ fails / slow ─▶ AWS Transcribe (streaming)
                                        ├─▶ POST /interviews/:id/turn ─▶ Kimi (Bedrock) ─▶ streamed reply (SSE)
speaker ◀─ Web Audio ◀─ per sentence ◀─ POST /interviews/speech/tts ─▶ Kokoro-82M fp32 (ONNX) ─▶ WAV
                                            └─ fails / slow ─▶ AWS Polly (neural or generative) ─▶ MP3
```

- The mic pauses while the interviewer speaks (no echo); "Skip" stops the voice and reopens the mic.
- Each sentence is requested as soon as it's complete, so speech starts before the whole reply has arrived.
- Measured on an M3 Pro in Docker: Kokoro fp32 makes a sentence in ~0.8 s (about 4x faster than real time at 4 threads); Whisper `small.en` transcribes a 10 s answer in ~1.6 s (6 threads), while you're still pausing. More threads made both slower.
- The speech server is private (port 8000 open only to the app server) and needs `SPEECH_TOKEN`.
- Interview settings live in `app_settings` (key `interview`), cached in Redis for 60 s and cleared on save; defaults are merged on every read.

## Security summary

- **CSRF:** non-GET requests need `X-Requested-With: qbank`, and any `Origin` the browser sends must be ours. The cookie is `SameSite=Lax`.
- **Rate limits** (fixed windows in Redis): login (8 per 15 min per IP and email), signup, forgot password, runs, and events.
- **Login errors** give the same message for an unknown email and a wrong password, and spend the same time hashing.
- **Disabling a user or changing a password** revokes their sessions.
- **Authorization:** the solution is never in the question payload; it's served only by the reveal endpoint, which records the reveal. Community drafts are visible only to the author and admins. Only the author or an admin can edit.
- **Admin:** invites are single-use and claimed atomically inside the sign-up transaction.

## Reminders

- Saving a todo with `remindAt` schedules a delayed BullMQ job, `todo-<id>-<epoch>`. Moving or deleting the todo removes that job. When the job fires, it re-checks that the todo is still open and the reminder time still matches.
- The user's preferences decide whether a reminder is in-app (stored and pushed over SSE), email (Nodemailer, verified addresses only), or both.
- An hourly job sends the daily digest at each user's chosen hour, and a "streak ends at midnight" warning at 20:00, both in the user's own time zone. A Redis key makes each one fire only once per day.
