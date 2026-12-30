# 08 · Caching service

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

A profile service puts a TTL cache in front of a slow user database (cache-aside). Reads check the cache first, writes go to the database and then invalidate the cache, "user not found" is cached briefly (negative caching), and concurrent misses for the same key share one database call (single flight). `src/user-service.ts` is the entry point. It uses `src/ttl-cache.ts`, `src/cache-keys.ts`, `src/errors.ts` and `src/repository.ts` (a fake database that counts calls and can simulate failures). `src/clock.ts` has a manual clock for tests.

## Your job
1. Run `npm test -- 08`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 08` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #3310 (enterprise customer, priority high)**
> "One of our admins in the `acme-eu` workspace switched to dark mode and German. A user in our `acme` workspace, whose id is `eu-7`, now also gets dark mode and German, and when they change it back it changes for the admin too. These are two different workspaces. This looks like a data leak to our security team."

> **Ticket #3317 (SRE, from the incident review of the database failover on Tuesday)**
> "The primary database failed over at 14:02 and was back at 14:02:03. For most users everything recovered on its own. But for about 40 users the profile page kept returning errors for the rest of the day, until we restarted the pods at 18:30. After the restart they were fine. The database was healthy the whole time after 14:02:03."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 08               # visible tests against src/
npx vitest 08                # watch mode while you work
npm run check -- 08          # visible tests + hidden-style checks against src/
npm run test:solution -- 08  # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/08-cache-service/SOLUTION.md). It contains spoilers.
