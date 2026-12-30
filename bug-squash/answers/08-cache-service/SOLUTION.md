# 08 · Caching service: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Cache bugs are about *state over time*. You need to reason about what is in the cache after each step, not just what one call returns.
- **Reading unfamiliar code fast.** The patterns here (cache-aside, negative caching, single flight, invalidate on write) are standard. Recognising them by name saves minutes.
- **Using AI critically.** Two bugs have an easy fix in the wrong layer (the service) when the real fault is in a shared helper (`errors.ts`, `ttl-cache.ts`).
- **Explaining fixes.** "Why must you never cache a transient error?" is a likely follow-up.

Interviewers score: number of bugs fixed, quality of fixes, whether you wrote a test before each ticket fix, and how you used the AI.

## Suggested approach for the 45 minutes

1. **0 to 5 min.** `npm test -- 08`. Five failures: two in the TTL area, three in the user service.
2. **5 to 10 min.** Read `user-service.ts` once. Name the patterns: cache-aside read, invalidate on write, negative cache, single flight. Then skim the helpers it calls.
3. **10 to 30 min.** Fix the failures one at a time. After each, rerun everything.
4. **30 to 45 min.** Ticket #3310 is a key problem (look at `cache-keys.ts`). Ticket #3317 is "stuck until restart", which means some state is never cleaned up after an error.
5. **Last 5 min.** `npm run check -- 08`, then notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | ttl-cache.ts | TTL in seconds used as milliseconds |
| 2 | L1 | user-service.ts | Update doesn't invalidate the cache |
| 3 | L2 | errors.ts | Transient errors cached as "not found" |
| 4 | L2 | user-service.ts | Cached `null` treated as a miss |
| 5 | L3 | cache-keys.ts | Key collision from a plain `join('-')` |
| 6 | L3 | user-service.ts | Failed load stays in the single-flight map forever |

### Bug 1 (L1): TTL in seconds used as milliseconds

- **Symptom:** a value with a 60 second TTL is gone after 59 seconds. In the service, users are reloaded on almost every request.
- **Where:** `src/ttl-cache.ts`, `set`.
- **Root cause:** the option is `ttlSeconds`, but `clock.now()` is in milliseconds. `now + ttlSeconds` makes a 300 second TTL last 300 ms.
- **Fix:**
  ```diff
  -    this.entries.set(key, { value, expiresAt: this.clock.now() + ttlSeconds });
  +    this.entries.set(key, { value, expiresAt: this.clock.now() + ttlSeconds * 1000 });
  ```
- **How to find it:** check units at every boundary. Write each variable's unit next to it: `now` (ms), `ttlSeconds` (s), `expiresAt` (ms). The addition mixes them.
- **Good prompt for the AI:** "List the unit of every number in `TtlCache.set` and `TtlCache.get`. Are any two numbers with different units added or compared?"
- **Where AI goes wrong:** it may change the service to pass `ttlSeconds * 1000`, or rename the option to `ttlMs`. The first leaves every other caller of `TtlCache` broken. The second changes the public API and the meaning of every existing config value. Fix the conversion in the one place that does it.

### Bug 2 (L1): Update doesn't invalidate the cache

- **Symptom:** after `updateUser('u1', { name: 'Asha K' })`, `getUser('u1')` still returns "Asha" for up to five minutes.
- **Where:** `src/user-service.ts`, `updateUser`.
- **Root cause:** cache-aside needs the write path to remove (or overwrite) the cached entry. The method writes to the database and returns, so the old value is served until it expires.
- **Fix:**
  ```diff
  -    return this.repo.updateUser(id, patch);
  +    const updated = await this.repo.updateUser(id, patch);
  +    this.users.delete(cacheKey('user', id));
  +    return updated;
  ```
- **How to find it:** for every write method, ask "which cache entries does this make stale?"
- **Good prompt for the AI:** "This is a cache-aside service. For `updateUser`, which cache keys become stale, and where should they be invalidated? Should we delete or overwrite?"
- **Where AI goes wrong:** it may suggest a shorter TTL, or `this.users.set(key, updated)` *before* the database write. A shorter TTL only shrinks the window. Writing to the cache before the database can leave the cache holding a value that was never saved if the write fails. Delete after a successful write is the standard choice. (Overwriting after the write is also fine, but has a race with a concurrent read that loaded the old value. Mention it if asked.)

### Bug 3 (L2): Transient errors cached as "not found"

- **Symptom:** when the database has a blip, `getUser` returns `null` instead of throwing. The test "reports a database blip as an error" fails. In production, users would be told "account not found" for 30 seconds after any timeout.
- **Where:** `src/errors.ts`, `isNotFound`. The symptom appears in `user-service.ts`.
- **Root cause:** `NotFoundError` and `TransientError` both extend `RepositoryError`. `isNotFound` checks for the *base* class, so every repository error counts as "not found" and gets negatively cached.
- **Fix:**
  ```diff
  -  return err instanceof RepositoryError;
  +  return err instanceof NotFoundError;
  ```
- **How to find it:** the service code looks right (`if (isNotFound(err)) ... else throw`). So step into `isNotFound` and check it against a `TransientError`. Read the class hierarchy.
- **Good prompt for the AI:** "Here are `errors.ts` and the catch block in `getUser`. For a `TransientError`, which branch runs, and why?"
- **Where AI goes wrong (one of the traps in this question):** shown only the service and the failing test, assistants tend to add `if (err instanceof TransientError) throw err;` at the top of the catch block. The test passes, but `getSettings` has the same problem, and the next new error type (say `PermissionError`) will be cached as "not found" too. The helper is wrong, so fix the helper.

### Bug 4 (L2): Cached `null` treated as a miss

- **Symptom:** looking up a user who doesn't exist hits the database every time (`repo.calls` is 3, not 1). Negative caching does nothing.
- **Where:** `src/user-service.ts`, `getUser`, the cache check. The contract it breaks is documented in `ttl-cache.ts`.
- **Root cause:** `TtlCache.get` returns `undefined` for a miss and the stored value for a hit, and the service stores `null` for "does not exist". `if (cached)` is false for `null`, so a negative-cache hit is treated as a miss. `getSettings` uses `!== undefined` correctly, which is a useful clue.
- **Fix:**
  ```diff
  -    if (cached) return cached;
  +    if (cached !== undefined) return cached;
  ```
- **How to find it:** count database calls. When the cache "doesn't work", log `cache.get(key)` right before the check. You'll see `null`, which is a hit.
- **Good prompt for the AI:** "`TtlCache.get` returns `undefined` on a miss. The service stores `null` for missing users. Does `getUser` treat a stored `null` as a hit?"
- **Where AI goes wrong:** it may suggest a `has(key)` method on the cache and call it before `get`. That's two lookups, and between them the entry can expire, so `get` returns `undefined` after `has` returned true. The single `!== undefined` check is simpler and correct.

### Bug 5 (L3): Key collision from a plain `join('-')`

- **Ticket:** #3310, settings shared between `acme-eu` / `7` and `acme` / `eu-7`.
- **Where:** `src/cache-keys.ts`, `cacheKey`.
- **Root cause:** `['settings', 'acme-eu', '7'].join('-')` and `['settings', 'acme', 'eu-7'].join('-')` are both `settings-acme-eu-7`. When the separator can appear inside a part, different inputs map to the same key. Here that leaks one tenant's data to another.
- **Fix:**
  ```diff
  -  return parts.join('-');
  +  return JSON.stringify(parts);
  ```
  Any unambiguous encoding works: escape the separator, prefix each part with its length, or use JSON.
- **How to find it:** compute both keys by hand. The ticket hands you both ids.
- **Good prompt for the AI:** "Can `cacheKey` return the same string for two different argument lists? Give an example with tenant and user ids that contain `-`."
- **Where AI goes wrong:** the usual suggestion is to change the separator to `:` or `|`. That only moves the problem: an id containing `:` collides again. Also, be careful with a fix that changes key format in production: all existing cache entries become misses after deploy, which is fine for a cache but worth saying.

### Bug 6 (L3): Failed load stays in the single-flight map forever

- **Ticket:** #3317, some users errored for hours after a 3 second failover, until restart.
- **Where:** `src/user-service.ts`, `singleFlight`.
- **Root cause:** the in-flight entry is removed in a `.then` callback, which only runs on success. When the load *fails*, the rejected promise stays in `inflight`. Every later call for that key gets the same rejected promise, without touching the database, until the process restarts. Only users who happened to be loaded during the failover were affected, which matches "about 40 users".
- **Fix:**
  ```diff
  -    const promise = load().then((value) => {
  +    const promise = load().finally(() => {
         this.inflight.delete(key);
  -      return value;
       });
  ```
- **How to find it:** the clue is "fine after restart", which means in-memory state. List every map in the service and ask "when is this entry removed?" for both success and failure.
- **Good prompt for the AI:** "In `singleFlight`, when is the entry removed from `inflight` if `load()` rejects? What do later callers get?"
- **Where AI goes wrong:** it may suggest retries around the repository call, or a TTL on the `inflight` map. Retries don't help: the database isn't even called again. A TTL hides the bug for a while. Cleanup must happen on every way out, which is exactly what `finally` is for.

## Regression tests to write

```ts
it('keeps settings of different tenants apart', async () => {
  repo.seedSettings('acme-eu', '7', { theme: 'dark', locale: 'de-DE' });
  repo.seedSettings('acme', 'eu-7', { theme: 'light', locale: 'en-GB' });
  expect(await service.getSettings('acme-eu', '7')).toMatchObject({ locale: 'de-DE' });
  expect(await service.getSettings('acme', 'eu-7')).toMatchObject({ locale: 'en-GB' });
});

it('recovers on the next call after a database blip', async () => {
  repo.failNext(1);
  await expect(service.getUser('u1')).rejects.toBeInstanceOf(TransientError);
  expect((await service.getUser('u1'))?.name).toBe('Asha');
  expect(repo.calls).toBe(2);
});
```

## Using AI well in this round

1. **Give it the helpers, not just the service.** Bugs 1, 3 and 5 live in small helper files. If the assistant only sees `user-service.ts`, it will patch `user-service.ts`.
2. **Ask about state over time.** "What is in `inflight` and in the cache after each of these three calls?" works better than "why does this fail?".
3. **Ask for units.** "List the unit of every number" finds Bug 1 in seconds.
4. **Give it the ticket's exact ids.** For Bug 5, the ids are the reproduction.
5. **Ask for the smallest change and where it belongs.** "Which file should own this fix?" is a good follow-up to any suggested patch.
6. **Check that no test was edited,** especially numbers like `120 * SECOND`.
7. **Run the full suite after each fix,** since Bugs 3 and 6 both affect what happens after a failure.

## How to test

```bash
npm test -- 08               # visible tests against src/
npm run check -- 08          # visible tests + checks against src/
npm run test:solution -- 08  # visible tests against solution/
npm run check:solution -- 08 # everything against solution/
```

## What interviewers ask afterwards

- **When is negative caching a good idea?** When lookups for missing keys are common (typos, scrapers, deleted users) and expensive. Keep the TTL short, cache only a definite "not found", and invalidate it on create.
- **How would you stop this class of bug in future?** Put units in names (`ttlSeconds`, `expiresAtMs`) or use a duration type. Lint rule against truthiness checks on values that can be `null`. A shared key builder with a test for separator collisions. And a chaos test: inject failures and check the system recovers without a restart.
- **What's the race in delete-on-write?** A reader misses, loads the *old* row, the writer updates and deletes the key, then the reader writes the old row into the cache. Fixes: short TTLs, versioned values, or delete again after a short delay ("delayed double delete").
- **How does this change with Redis and 20 pods?** The cache is shared, so invalidation works across pods, but single flight is still per pod. Use a short Redis lock or accept up to 20 loads per key. Key collisions now leak across the whole fleet, so the key encoding matters even more.
