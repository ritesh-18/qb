# 19 · Configuration loader

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

Every service in our shop backend loads its settings with this module. Settings come in three layers: built-in defaults, an optional JSON config file, and `APP__`-prefixed environment variables (`APP__DB__POOL_SIZE=20`), with later layers winning. `src/defaults.ts` holds the defaults, `src/merge.ts` the deep merge and path helpers, `src/env.ts` turns environment variables into typed values, `src/validate.ts` checks the result, `src/loader.ts` puts it together, and `src/redact.ts` makes a log-safe copy.

## Your job
1. Run `npm test -- 19`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 19` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #6120 (Platform on-call):** "Two odd things in staging since the config refactor, maybe related. (1) We set `APP__DB__RETRIES=3` and the DB client logs show it retrying a failed query 31 times before giving up. (2) We set `APP__FEATURES__UPI_AUTOPAY=false` to keep UPI Autopay off until the NPCI certification is done, but staging users can see the UPI Autopay option. `APP__FEATURES__NEW_CHECKOUT=false` works fine, though."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands
```bash
npm test -- 19                 # visible tests against your code in src/
npx vitest 19                  # watch mode while you work
npm run check -- 19            # visible tests + hidden-style checks
npm run test:solution -- 19    # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/19-config-merger/SOLUTION.md). It contains spoilers.
