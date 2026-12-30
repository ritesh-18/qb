# Interview Practice platform

A private, invite-only website for the question bank in `practice/`. You and your friends can:
- read every question,
- write code in the browser and run the real tests in a sandbox,
- track streaks and progress,
- plan practice on a calendar with reminders,
- create new questions of your own.

```
practice/                  ← the question bank (source of truth, in Git)
└── platform/              ← this monorepo (npm workspaces)
    ├── apps/web           React 19 + Vite + Tailwind + Monaco         (Vercel / Amplify / any static host)
    ├── apps/api           NestJS 11 + Drizzle + BullMQ + Nodemailer   (EC2 #1, Docker)
    ├── apps/worker        Node + dockerode: runs code in sandboxes    (EC2 #3, systemd, gVisor)
    ├── packages/shared    Types and zod schemas shared by all three
    ├── sandbox/           The sandbox image: Node + Vitest + every question's tests
    ├── infra/             Production compose files, Caddy, worker setup, backups
    ├── scripts/smoke.mjs  End-to-end test of every API flow
    └── docs/              API.md, ARCHITECTURE.md, DEPLOY.md
```

## Run it locally

You need Node 22.12 or newer, and Docker Desktop running.

```bash
cd practice/platform
cp .env.example .env
npm install

npm run infra:up        # Postgres :5544, Redis :6390, Mailpit :1026 (inbox at http://localhost:8026)
npm run sandbox:build   # builds qbank-sandbox:local (about 20 s; rebuild when tests change)
npm run build           # shared, api, worker, web
npm run db:migrate
npm run seed            # admin@qbank.local / admin12345, and prints an invite link
npm run content:sync    # imports the 478 questions from practice/

npm run dev             # api :4000, worker, web :5180, all in watch mode
```

Open **http://localhost:5180**.

- **Admin area:** http://localhost:5180/admin/login. It lets in admins only; other accounts are signed out. After login you land on **/admin/invites**, where you invite friends:
  - Write a name, an email and an optional note.
  - The app emails the link, or gives you a ticket to copy or send on WhatsApp.
- **Your admin login** is in `platform/.admin-credentials.local` (git-ignored).
  - To create or reset it: `SEED_ADMIN_EMAIL=you@x.com SEED_ADMIN_PASSWORD=... npm run admin:reset -w @qbank/api`.
  - `npm run seed` also creates the demo admin `admin@qbank.local` / `admin12345`, which the smoke test uses. Don't seed it in production.
- **AI study assistant (⌘J, or "ask ai" in the top bar):**
  - Hints in three steps, never the full answer.
  - "Why is it failing?" on failed runs.
  - A review after you pass.
  - An HLD interviewer.
  - Feedback on behavioural answers.
  - Puzzle hints and a general study chat.
- **Choosing the AI provider:** set one of these in `.env`, then restart the API:
  - `AI_PROVIDER=bedrock`: Claude on Amazon Bedrock. Hints, "why is it failing", puzzle hints and chat go to Haiku (`BEDROCK_MODEL_FAST`); code review, the HLD interviewer and STAR feedback go to Sonnet (`BEDROCK_MODEL_SMART`, modes listed in `AI_SMART_MODES`). It uses your AWS credentials (access keys, instance role, `AWS_PROFILE` or `AWS_BEARER_TOKEN_BEDROCK`) and `AWS_REGION`. With `BEDROCK_API=converse` it can use any Bedrock text model instead of Claude, for example `us.moonshotai.kimi-k3.1` for both.
  - `AI_PROVIDER=openai` (plus `OPENAI_API_KEY`) or `AI_PROVIDER=gemini` (plus `GEMINI_API_KEY`).
  - `AI_PROVIDER=mock` works locally without a key.
  - The assistant answers only study questions.
  - Your code goes to the provider only when someone clicks.
  - Each person gets `AI_DAILY_LIMIT` messages a day, and **Admin → AI usage** shows usage and an approximate cost.
- **Mock interviews (sidebar → Mock interview, or `start interview` in ⌘K):**
  - Coding (DSA, backend/LLD or AI engineering questions, with an editor and real test runs), system design (with a shared notes pad), behavioural, and **Resume + JD** rounds. Lengths 15/30/45 minutes.
  - **Resume + JD:** upload a resume (PDF, DOCX or text, up to 5 MB) and optionally a job description (upload or paste). Both are parsed into structured profiles; the app shows which requirements your resume covers and which it doesn't, and the interviewer deep-dives your real projects, probes the gaps and asks role-specific scenarios. Emails, phone numbers and links are removed before anything is stored or sent to the model. Saved documents can be reused or deleted.
  - The interviewer is the configured AI model (Kimi K3.1 on Bedrock here). It asks one question at a time, follows up, watches your code and test results, and wraps up on time.
  - **Voice, on the server:** the browser only records and plays. Our speech server (`apps/speech`, `docker compose up -d speech`) runs **Kokoro-82M at full precision (fp32)** to speak and **faster-whisper `small.en`** to listen, on CPU. If it's down or slow, the API falls back to **Amazon Polly** (speak) and **Amazon Transcribe** (listen) with the same AWS credentials as Bedrock. A short pause sends your answer; you can also type.
  - At the end you get a scorecard: verdict stamp, a 1-5 score per dimension, strengths, what to improve and what to practise next. Past interviews stay in the history.
  - **Admin → Interview** controls everything without a restart: on/off, which rounds, lengths, daily and per-interview limits, the interviewer model, reply/scorecard token budgets, default voice and speed, the pause that sends an answer, interviewer names, and extra instructions for the interviewer.
- **Keyboard:** press **⌘K** (or **/**) anywhere in the app for the command bar. Type `cd dsa/`, `go calendar`, `theme dark` or `invite`, or any words to search questions. Emails (verification, reset, reminders) land in Mailpit at http://localhost:8026.

**Everything in Docker:** `docker compose --profile app up -d --build` runs the API and web (nginx) at http://localhost:8080. The worker still runs on the host (`npm run dev -w @qbank/worker`) because it starts sandbox containers through the Docker socket. See ARCHITECTURE.md for why.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test -w @qbank/worker` | Sandbox security: network blocked, read-only filesystem, non-root user, memory bombs, fork bombs and infinite loops contained, large payloads, community tests. Also runs real solutions and starters. |
| `node scripts/smoke.mjs` | 137 end-to-end checks on a running stack: auth, invites, email verify and reset (through Mailpit), runs, Bug Squash checks, drafts, the dashboard, reminders, SSE, authoring with verify and publish, admin, the AI assistant and mock interviews (these need the API on `AI_PROVIDER=mock` and `SPEECH_PROVIDER=mock`). |
| `npm test -w @qbank/api` | The Bedrock (Claude and Converse), OpenAI and Gemini code paths against a local fake server: streaming, token usage, auth headers, errors; plus scorecard parsing and the resume/JD parser helpers: contact-detail removal, matching, file checks (no keys needed) |
| `python3 apps/speech/selftest.py http://localhost:8100 <token>` | Speech server round trip: Kokoro speaks a sentence and Whisper must hear it back; token required |
| `npm run typecheck` | Every workspace |
| CI (`.github/workflows/ci.yml`) | All of the above, plus the question bank itself: every solution passes and every starter fails |

## Common tasks

| Task | How |
| --- | --- |
| Add or change a question in Git | Edit `practice/<track>/...`, run `npm run sandbox:build` and `npm run content:sync` (or **Admin → System → Sync content**). |
| Add a question from the website | **My questions → New question**. Verify, then publish. **Export** turns it into a Git folder when you want to keep it in the bank. |
| Reset the local database | `docker compose down -v && npm run infra:up && npm run db:migrate && npm run seed && npm run content:sync` |
| Change the schema | Edit `apps/api/src/db/schema.ts`, then `npm run db:generate -w @qbank/api` and `npm run db:migrate` |

Deploying to AWS: [docs/DEPLOY.md](docs/DEPLOY.md). How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
