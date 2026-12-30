# Bug Squash: AI-assisted debugging round

20 practice rounds modelled on the "Bug Squash" interview some companies run (Stripe is the best known). You get a small, realistic codebase with **5 to 7 bugs** and some bug reports. You have 45 to 60 minutes to find and fix as many as you can. **AI tools are allowed**, so use Claude Code, Cursor, Copilot or ChatGPT exactly as you would at work.

What's being tested is your judgement: whether you read the code, find the real cause, make the smallest correct fix, write a test for it, and can explain every change, including the ones the AI suggested.

## Set up once

```bash
cd practice/bug-squash
npm install
```

## How each round works

```
01-payments-ledger/
  README.md     the scenario, bug reports and rules (start here)
  src/          the BUGGY code: you fix this
  tests/        visible tests: some fail
  checks/       checks for the bugs that have no visible test (run at the end)

answers/01-payments-ledger/      spoilers: open only when you've finished
  SOLUTION.md   every bug explained: cause, fix, how to find it, good AI prompts, where AI goes wrong
  solution/     the fixed code
```

The answers are in a separate folder, so you can open a round without seeing them. If your AI tool can read the whole project, tell it not to open `answers/`, or open only the round folder in your editor.

| Level | How you find out about the bug |
| --- | --- |
| L1 | A visible test fails, and the cause is near the failure. |
| L2 | A visible test fails, but the cause is somewhere else: another file, shared state, async ordering. |
| L3 | **No test.** Only a customer's bug report. Write a failing test first, then fix it. |

## Commands

| What | Command |
| --- | --- |
| Run the visible tests | `npm test -- 01` |
| Watch mode | `npx vitest 01` |
| Run the visible tests **and** the hidden-style checks | `npm run check -- 01` |
| Confirm everything passes against the fixed code in `answers/` | `npm run check:solution -- 01` |

## Playing it like the real interview

1. Set a 45-minute timer. Don't open the `answers/` folder.
2. Spend the first 5 minutes running the tests and reading the file structure. Don't start fixing yet.
3. Fix one bug at a time, and run the whole suite after each fix. If you use git, commit after each fix.
4. Talk out loud, or write notes: what you think is wrong, and why.
5. Never accept an AI fix you can't explain. Check that it didn't change a test.
6. At the end, run `npm run check -- NN`, then read `answers/NN-.../SOLUTION.md` and compare.

## Rounds

| # | Round | Codebase |
| --- | --- | --- |
| 01 | [Payments ledger](./01-payments-ledger/README.md) | accounts, transfers, balances in paise (integer), refunds |
| 02 | [API rate limiter service](./02-rate-limiter-service/README.md) | sliding window limiter per API key with tiers |
| 03 | [Subscription billing with proration](./03-subscription-proration/README.md) | plans, upgrades mid-cycle, invoices |
| 04 | [Webhook dispatcher](./04-webhook-dispatcher/README.md) | queue of events, delivery with retries and HMAC signatures |
| 05 | [Inventory reservations](./05-inventory-reservations/README.md) | reserve/confirm/release with expiry |
| 06 | [CSV import pipeline](./06-csv-import-pipeline/README.md) | parse, validate, batch insert into an in-memory DB |
| 07 | [Cursor pagination API](./07-cursor-pagination-api/README.md) | list endpoint over sorted records |
| 08 | [Caching service](./08-cache-service/README.md) | TTL cache in front of a slow repository |
| 09 | [Background job scheduler](./09-job-scheduler/README.md) | recurring jobs, retries, concurrency limit |
| 10 | [Currency conversion service](./10-currency-converter/README.md) | rates cache, conversion, rounding to minor units |
| 11 | [Product search ranking](./11-search-ranking/README.md) | scoring, filtering, sorting, pagination |
| 12 | [Authentication and sessions](./12-auth-sessions/README.md) | login, password hashing, sessions with expiry |
| 13 | [In-process event bus](./13-event-bus/README.md) | subscribe/publish with async handlers |
| 14 | [RAG retriever](./14-rag-retriever/README.md) | chunker, embeddings (mock), cosine top-k, metadata filter |
| 15 | [LLM chat context builder](./15-chat-context-builder/README.md) | token counting, history truncation, system prompt |
| 16 | [Streaming SSE client](./16-sse-stream-client/README.md) | parse server-sent events from chunks into tokens |
| 17 | [Agent tool-calling loop](./17-agent-tool-loop/README.md) | mock LLM, tool registry, step loop |
| 18 | [Order lifecycle service](./18-order-state-machine/README.md) | order states, transitions, refunds, events |
| 19 | [Configuration loader](./19-config-merger/README.md) | defaults + file + env merge with validation |
| 20 | [Analytics aggregator](./20-analytics-aggregator/README.md) | events into daily buckets, percentiles, unique users |
