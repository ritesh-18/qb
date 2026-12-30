# 19 · Configuration loader: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Config bugs are about values that are almost right: a string where a number should be, a list with one extra item, a setting that leaks from one load to the next.
- **Reading unfamiliar code fast.** Six short files. The data flow is: defaults + file → `deepMerge` → env layer (`envOverrides`) → `deepMerge` → `validateConfig`.
- **Using AI critically.** "Env var ignored" and "value leaks between tests" have many plausible-looking fixes. Only one per bug is right.
- **Explaining fixes.** JavaScript truthiness, mutation of shared objects, and argument order are the three ideas here.

Interviewers score: number of bugs fixed, quality of each fix, whether you wrote a test for the ticket, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 19`. Six failures. Some are the same bug seen twice.
2. **(2 min)** Run a suspicious failure alone (`npx vitest 19 -t "hides secrets"`). It passes alone. **A test that fails only with the others means shared state is leaking.** Note that before you touch anything.
3. **(5 min)** Read `merge.ts` closely: it's used by everything.
4. **(15 min)** Fix the merge bugs first, then env, then loader. Re-run after each fix; some failures go away together.
5. **(15 min)** The ticket. Two symptoms, one cause. Find what `RETRIES` and `UPI_AUTOPAY` have in common that `NEW_CHECKOUT` doesn't.

## The bugs

### Bug 1 (L1): `"false"` from the environment is `true`

- **Symptom:** `turns a feature off with "false"` gets `newCheckout: true`.
- **Where:** `src/env.ts`, `coerce()`, the `boolean` case.
- **Root cause:** `Boolean(raw.trim())` is `true` for every non-empty string, including `"false"` and `"0"`. Environment variables are always strings.
- **Fix:**
  ```diff
  -    case 'boolean':
  -      return Boolean(raw.trim());
  +    case 'boolean': {
  +      const v = raw.trim().toLowerCase();
  +      if (v === 'true' || v === '1' || v === 'yes') return true;
  +      if (v === 'false' || v === '0' || v === 'no') return false;
  +      throw new ConfigError(`${name} must be true or false, got "${raw}"`);
  +    }
  ```
- **How to find it:** The test calls `envOverrides` directly, so the bug is in `env.ts`. Try `Boolean('false')` in a Node REPL.
- **Good prompt for the AI:** "coerce() turns the env string 'false' into true. Fix it so true/1/yes and false/0/no work and anything else is a ConfigError."
- **Where AI goes wrong:** The common quick fix is `return raw === 'true'`. It passes this test, but `"TRUE"` and `"1"` silently become `false`, and a typo like `"ture"` turns a feature off without any error. Rejecting unknown values is the safer design.

### Bug 2 (L1): lists are merged index by index instead of replaced

- **Symptom:** `a list in the config file replaces the default list` gets the file's origin **plus** the second default origin. `rejects a config file that is not a JSON object` also fails: `[1, 2]` is accepted.
- **Where:** `src/merge.ts`, `isPlainObject()`.
- **Root cause:** `typeof [] === 'object'`, so arrays count as "plain objects" and `deepMerge` merges them key by key: index 0 from the file, index 1 from the defaults. The same helper is used by `parseConfigFile`, which is why a second test fails.
- **Fix:**
  ```diff
  -  return typeof value === 'object' && value !== null;
  +  return typeof value === 'object' && value !== null && !Array.isArray(value);
  ```
- **How to find it:** The received list is "file item, then default item 2". That's index-by-index merging. Then look at what decides "merge" vs "replace".
- **Good prompt for the AI:** "deepMerge merges arrays element by element. The docs comment says arrays in source should replace. Which check decides whether to recurse?"
- **Where AI goes wrong:** Assistants often add `if (key === 'origins')` or an `Array.isArray(value)` check inside `deepMerge` only. The second fixes the merge but leaves `parseConfigFile` accepting arrays. Fixing the shared helper fixes both.

### Bug 3 (L2): `deepMerge` modifies the defaults

- **Symptom:** `loading with a file does not affect a later load without one` gets `db.mumbai.prod` instead of `localhost`. `hides secrets when logging` fails with "db.ssl must be on in production", even though it never sets production. It passes when run alone.
- **Where:** `src/merge.ts`, `deepMerge()`. The symptom appears in `loadConfig`.
- **Root cause:** `const out = target` writes the source's values straight into `target`. The first call is `deepMerge(DEFAULT_CONFIG, file)`, so every file setting is written into the shared defaults and stays there for every later load in the process.
- **Fix:**
  ```diff
  -  const out: Json = target;
  +  const out: Json = { ...target };
  ```
  A shallow copy at each level is enough, because the recursion makes a new copy for each nested object it merges.
- **How to find it:** "Passes alone, fails in the suite" points to shared state. Log `DEFAULT_CONFIG.db.host` after the first `loadConfig` call.
- **Good prompt for the AI:** "After loadConfig({ file: { db: { host: 'x' } } }), DEFAULT_CONFIG.db.host is 'x'. Which function writes into its input, and what's the smallest fix?"
- **Where AI goes wrong:** The common suggestion is `deepMerge(structuredClone(DEFAULT_CONFIG), ...)` in the loader, or `Object.freeze(DEFAULT_CONFIG)`. The clone fixes the loader but `deepMerge` still breaks its documented contract ("Neither input is modified") for every other caller. A shallow freeze stops the top level but not `db`, and a deep freeze turns this into a `TypeError` at startup. Fix the function.

### Bug 4 (L2): the config file wins over environment variables

- **Symptom:** `an environment variable overrides the config file` gets 8000 instead of 9000.
- **Where:** `src/loader.ts`, `loadConfig()`.
- **Root cause:** `deepMerge(target, source)` lets `source` win. The loader calls `deepMerge(overrides, base)`, so the file and defaults win over the env layer. And because `base` contains every key, the env layer is always ignored, not just when there's a file.
- **Fix:**
  ```diff
  -  const merged = deepMerge(overrides, base);
  +  const merged = deepMerge(base, overrides);
  ```
- **How to find it:** Check that `envOverrides` returns `{ server: { port: 9000 } }` (it does). So the value is lost in the merge. Then read which argument of `deepMerge` wins.
- **Good prompt for the AI:** "envOverrides returns { server: { port: 9000 } } but loadConfig returns 8000. In deepMerge(target, source), which argument wins? Check how loadConfig calls it."
- **Where AI goes wrong:** This is the **AI-trap bug**. Shown only the failing test, assistants often "fix" `deepMerge` so that `target` wins (`out[key] = current ?? value`). That makes this test pass and breaks every other merge: file values stop overriding defaults. Another suggestion is to apply env vars directly to `process.env` reads in the code that uses the config. The bug is one swapped pair of arguments.

### Bug 5 (L3): env values for settings whose default is falsy stay strings

- **Symptom:** The ticket. `APP__DB__RETRIES=3` becomes the string `"3"`, and `"3" + 1` is `"31"`. `APP__FEATURES__UPI_AUTOPAY=false` becomes the string `"false"`, which is truthy, so the feature is on. `NEW_CHECKOUT` works because its default is `true`.
- **Where:** `src/env.ts`, `coerce()`, the first line.
- **Root cause:** The type of the target setting is found with `!current ? 'string' : ...`. That treats `0`, `false` and `''` as "no current value", so they fall back to `string`. The check should be for `undefined` only.
- **Fix:**
  ```diff
  -  const kind = !current ? 'string' : Array.isArray(current) ? 'array' : typeof current;
  +  const kind = current === undefined ? 'string' : Array.isArray(current) ? 'array' : typeof current;
  ```
- **How to find it:** Find what the two broken settings have in common: both defaults are falsy (`0` and `false`), and the working one is `true`. Then look for a truthiness check. `"31"` is a classic clue for string concatenation.
- **Good prompt for the AI:** "APP__DB__RETRIES=3 ends up as the string '3' but APP__SERVER__PORT=9000 becomes a number. retries defaults to 0, port to 8080. Find where the type of the target setting is decided."
- **Where AI goes wrong:** Assistants often suggest `Number(config.db.retries)` in the DB client, or adding `retries` to validation. Both treat one symptom. Also, after fixing bug 1 you might think UPI Autopay is fixed too. It isn't. That's why the ticket mentions both settings.

## Regression tests to write

```ts
it('APP__DB__RETRIES=3 gives the number 3 when the default is 0', () => {
  expect(loadConfig({ env: { APP__DB__RETRIES: '3' } }).db.retries).toBe(3);
});

it('a feature that defaults to off stays off with "false"', () => {
  expect(loadConfig({ env: { APP__FEATURES__UPI_AUTOPAY: 'false' } }).features.upiAutopay).toBe(false);
});
```

A good extra: loop over every leaf of `DEFAULT_CONFIG`, set an env var for it, and assert the loaded value has the same `typeof` as the default. That one test covers the whole class.

## Using AI well in this round

1. **Give it the contract.** `deepMerge`'s comment says which argument wins and that inputs aren't modified. Paste it with the failing test.
2. **Tell it what you've already ruled out.** "envOverrides returns the right object" stops the AI from rewriting `env.ts` for bug 4.
3. **Mention "passes alone, fails together".** That sentence makes most assistants look for shared state immediately.
4. **Ask for the class of bug.** "Where else in this codebase is truthiness used to mean 'not set'?" finds bugs 1 and 5 together.
5. **Reject fixes in the consumer.** `Number(config.db.retries)` in the DB client is the wrong layer.
6. **Check it didn't change the tests or DEFAULT_CONFIG** to make things pass.
7. **Run the full suite after each fix.** Fixing bug 3 before bug 2 changes how bug 2 shows up: the merged list becomes an object with keys `0` and `1`, so validation throws `cors.origins must be a list` instead of returning a wrong list.

## How to test

```bash
npm test -- 19                 # visible tests against src/
npm run check -- 19            # plus the hidden-style checks
npm run test:solution -- 19    # visible tests against solution/
npm run check:solution -- 19   # everything against solution/
```

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Validate the final config with a schema library (zod, valibot) that coerces and checks types, so `"3"` either becomes `3` or fails at startup. Make `DEFAULT_CONFIG` deeply readonly (`as const` or `Readonly<>` types) so mutation is a type error.
- **Why fail at startup instead of using a default?** A wrong config that boots is worse than one that doesn't. Crashing on deploy is caught in minutes; a silent `"31"` retries can take days to notice.
- **How would you test the precedence rules?** A small table test: for one setting, every combination of default / file / env present, and the expected winner.
- **Should feature flags live in env vars?** For a few long-lived switches, fine. For gradual rollouts or per-user flags, use a flag service, so you can change them without a deploy.
- **How do you keep secrets out of logs?** Redact by key name at the logging boundary (like `redactSecrets`), and better, load secrets from a secret manager rather than plain env vars.
