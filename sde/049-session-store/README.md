# 049 · Session store

**Topic:** authentication, web security, concurrency · **Asked at:** backend rounds at Flipkart, Myntra, Zoho, Atlassian, and as part of "design login / design a shopping cart" questions

Build the server-side session store behind a `sessionId` cookie: create sessions, expire idle ones, limit how many a user can have, and protect against session fixation and lost updates. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 049                # your code
npm run test:solution -- 049   # the reference solution
```

---

## L1 · Create, get, destroy with sliding expiry

```ts
const store = new SessionStore({ idleTimeoutMs: 30 * 60_000 });
const s = store.create('user-1', { cart: [] });  // { id, userId, data, createdAt, lastAccessAt, version: 1 }
store.get(s.id);       // the session; also resets the idle timer
store.destroy(s.id);   // true
```

- Options: `idleTimeoutMs` (required, must be > 0, else `RangeError`), `now` (default `Date.now`), `generateId` (default 16 random bytes as hex; the tests inject `s1`, `s2`, ...).
- `create(userId, data = {})` returns a `Session`: `{ id, userId, data, createdAt, lastAccessAt, version }`, with both times set to `now()` and `version: 1`.
- `get(id)` returns the session and sets `lastAccessAt = now()` (a **sliding** expiry). It returns `undefined` for unknown or expired ids.
- A session is expired when `now() - lastAccessAt >= idleTimeoutMs`. Remove expired sessions when you come across them.
- `destroy(id)` returns `true` if it removed a live session, `false` otherwise (unknown or already expired).
- **Return copies.** Changing a returned session, or the `data` object you passed to `create`, must not change what's stored (`structuredClone` helps).

## L2 · Absolute timeout and per-user limits

- `absoluteTimeoutMs`: a session also expires when `now() - createdAt >= absoluteTimeoutMs`, however active it is.
- `maxSessionsPerUser`: when `create` would give a user more live sessions than this, destroy that user's **oldest** live sessions (by `createdAt`) first. Expired sessions don't count. Other users aren't affected.
- `listUserSessions(userId)` returns the user's live sessions, oldest first. It does **not** refresh them.
- `destroyAllForUser(userId)` removes all of the user's live sessions and returns how many it removed.

## L3 · Fixation protection and concurrent updates

- `regenerate(id)` moves a live session to a **new id** and returns it. The old id stops working immediately. `userId`, `data`, `version` and **`createdAt` stay the same** (so regenerating can't extend the absolute timeout). `lastAccessAt` becomes `now()`. Unknown or expired ids return `undefined`. Call this after login.
- `update(id, patch, expectedVersion)` changes `data` using optimistic concurrency, with per-key merging:
  - The caller says which `version` it read. If **none of the patched keys** has changed since that version, apply the patch: set each key (a value of `undefined` deletes the key), increment `version` by 1, set `lastAccessAt = now()`, and return the session.
  - If any patched key **was** changed by an update after `expectedVersion`, throw `SessionConflictError` with `keys` listing those keys, and apply nothing.
  - So two tabs that both read version 1 can update **different** keys without conflict, but the second write to the **same** key fails.
  - A missing or expired session throws an `Error` containing `not found`. An `expectedVersion` that isn't an integer between 1 and the current version throws a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
