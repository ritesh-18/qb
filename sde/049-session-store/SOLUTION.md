# 049 · Session store: Solution and analysis

## Why interviewers ask this

- **Sessions are at the centre of web security.** The OWASP Session Management Cheat Sheet lists idle timeouts, absolute timeouts, regenerating the id on login, and limits on concurrent sessions. Interviewers use this question to see whether you know these rules and the attacks they stop.
- **It's a good LLD (low-level design) exercise.** Two indexes (by session id and by user), lazy expiry with an injected clock, and returning copies instead of internal objects.
- **The L3 merge problem is real.** A shopping cart open in two tabs, or two API calls from a single-page app, can overwrite each other's session changes. Express-session, Rails and Django all store the whole session as one blob, so the last write wins by default.

**At SDE-2 level, they expect you to:** build L1 and L2 cleanly with O(1) lookups, explain fixation and why `createdAt` is preserved, and propose a sensible concurrency strategy for session data.

## The key idea

Two maps, plus expiry checked whenever a session is touched:

```
sessions: id ──► { userId, data, createdAt, lastAccessAt, version, keyVersions }
byUser:   userId ──► Set(ids)                 (for limits and "log out everywhere")

live(id):  idle = now - lastAccessAt >= idleTimeout
           abs  = now - createdAt    >= absoluteTimeout
           either → remove and treat as missing
```

**Session fixation:** an attacker gets a valid session id (say `abc`) and tricks the victim into using it, through a link or a cookie set from a sibling subdomain. The victim logs in, and the server attaches their account to `abc`, which the attacker also knows. Regenerating the id at login breaks this:

```
before login:  cookie = abc  (attacker knows it)
login:         regenerate(abc) → xyz;  abc is now dead
after login:   cookie = xyz  (attacker doesn't know it)
```

**Per-key merging** records, for each key, the version at which it last changed:

```
v1  data { cart: [], theme: 'light' }            keyVersions {}
tab A (read v1): update { cart: ['phone'] } @1  → cart last changed at 1? no → apply → v2, cart@2
tab B (read v1): update { theme: 'dark' }   @1  → theme changed after 1?  no → apply → v3, theme@3
tab B (read v1): update { cart: ['tv'] }    @1  → cart changed at 2 > 1   → SessionConflictError(['cart'])
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | create/get/destroy, sliding idle expiry | Lazy expiry through one `live(id)` helper. Return deep copies. |
| L2 | Absolute timeout, max sessions per user, list/destroy all | A `byUser` index so per-user operations don't scan every session. |
| L3 | `regenerate`, merging `update` | Keep `createdAt` on regenerate. Track a version per key so only real conflicts fail. |

### Why both idle and absolute timeouts?

The idle timeout logs out someone who walked away from a shared computer. The absolute timeout limits how long a **stolen** session id stays useful. With only a sliding timeout, an attacker who keeps the session busy (a script calling `get` every few minutes) could use it forever. Banking apps often use something like 15 minutes idle and 8 to 12 hours absolute.

### Why evict the oldest session at the limit, rather than refuse the new login?

Refusing the login locks out a user who lost their old device. Evicting the oldest matches what users expect from apps like Netflix ("you were signed out on your oldest device"). Some products prefer to ask the user which session to end. Either way, say the choice out loud.

### Why return copies?

If `get` returned the internal object, a route handler doing `session.data.isAdmin = true` would change the store without going through `update`, skipping version checks and persistence. In a real store backed by Redis you'd naturally get copies, because data is serialised. The in-memory version must behave the same.

### Why per-key versions instead of one version for everything?

A single version number would reject tab B's `theme` change just because tab A changed `cart`, even though they don't conflict. Tracking the last-changed version of each key turns most "conflicts" into safe merges and only rejects true write-write conflicts on the same key. This is the same idea as field-level optimistic locking.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private live(id: string): Entry | undefined {
  const e = this.sessions.get(id);
  if (!e) return undefined;
  const t = this.now();
  const idle = t - e.lastAccessAt >= this.options.idleTimeoutMs;
  const abs = this.options.absoluteTimeoutMs !== undefined && t - e.createdAt >= this.options.absoluteTimeoutMs;
  if (idle || abs) { this.remove(id); return undefined; }
  return e;
}

create(userId: string, data: Record<string, unknown> = {}): Session {
  const max = this.options.maxSessionsPerUser;
  if (max !== undefined) {
    const live = this.liveIdsForUser(userId);          // oldest first, expired ones dropped
    while (live.length >= max) this.remove(live.shift()!);
  }
  // ... build the entry with version 1, insert into both maps, return a copy
}

regenerate(id: string): Session | undefined {
  const e = this.live(id);
  if (!e) return undefined;
  this.remove(id);
  const next = { ...e, id: this.uniqueId(), lastAccessAt: this.now(), keyVersions: new Map(e.keyVersions) };
  this.insert(next);                                    // createdAt unchanged
  return snapshot(next);
}

update(id: string, patch: Record<string, unknown>, expectedVersion: number): Session {
  const e = this.live(id);
  if (!e) throw new Error(`session ${id} not found`);
  // ... validate expectedVersion
  const keys = Object.keys(patch);
  const conflicts = keys.filter((k) => (e.keyVersions.get(k) ?? 0) > expectedVersion);
  if (conflicts.length) throw new SessionConflictError(conflicts);
  e.version++;
  for (const k of keys) {
    if (patch[k] === undefined) delete e.data[k]; else e.data[k] = structuredClone(patch[k]);
    e.keyVersions.set(k, e.version);
  }
  e.lastAccessAt = this.now();
  return snapshot(e);
}
```

## Complexity

With s = sessions for one user and d = size of a session's data:

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `destroy` | O(d) | O(1) lookup, plus copying the data. |
| `create` | O(s log s + d) | Sorting the user's sessions when a limit is set. s is small (a few devices). |
| `listUserSessions`, `destroyAllForUser` | O(s log s) | |
| `regenerate` | O(d + keys) | |
| `update` | O(patch size + d) | |
| Space | O(sessions × d) | Expired sessions linger until touched. A periodic sweep or Redis TTLs clean them up. |

## Common mistakes

1. **Not regenerating the id at login**, which leaves the app open to session fixation.
2. **Resetting `createdAt` on regenerate**, which lets anyone extend a session forever by triggering regeneration.
3. **Only a sliding timeout**, so a stolen session never dies while it's kept busy.
4. **Session ids from `Math.random()`** or a counter. They must come from a cryptographically secure generator with at least 64 bits of entropy (OWASP's guidance), so they can't be guessed.
5. **Returning internal objects**, so callers change state without going through the API.
6. **Last-write-wins on the whole blob**, which silently drops a cart item added in another tab.
7. **Counting expired sessions towards the limit**, which evicts a live session to make room for a dead one.
8. **`listUserSessions` refreshing sessions.** An admin page that lists sessions would keep them all alive.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| creates and reads back | Shape of a session, initial version. |
| idle timeout | Boundary: expired exactly at `idleTimeoutMs`. |
| sliding expiry | `get` refreshes `lastAccessAt`. |
| returns copies | Mistake 5, for both input and output. |
| destroy | Return value, including for an already-expired session. |
| absolute timeout | Expires even while active (mistake 3). |
| evicts oldest at the limit | The right session goes, other users untouched. |
| expired sessions not counted | Mistake 7. |
| list does not refresh | Mistake 8. |
| destroy all for user | "Log out everywhere". |
| regenerate | New id works, old id dead, user index updated. |
| regenerate keeps the absolute deadline | Mistake 2. |
| update with delete and version bump | Patch semantics. |
| merges different keys | The two-tabs case that whole-blob locking gets wrong (mistake 6). |
| stale update on the same key | Conflict reported with the key, nothing applied, retry with the new version works. |
| update validation | Missing session, bad versions. |

## How to test

```bash
cd practice/sde
npm test -- 049
npx vitest 049                  # watch mode
npx vitest run 049 -t "L2"      # one level
npm run test:solution -- 049
```

## Follow-up questions to expect

- **"How do you run this across many servers?"** Store sessions in Redis: a hash per session with `EXPIRE` for the idle timeout (reset on each access), and a set per user for the index. Store `createdAt` so the absolute timeout can be checked on read. Sticky sessions on the load balancer avoid a shared store but break when a server dies.
- **"Sessions or JWTs?"** Server sessions are easy to revoke and keep the cookie small. JWTs (question 048) avoid a lookup per request but are hard to revoke. Many products keep a server session for the browser and use short-lived JWTs between internal services.
- **"How do you make the cookie itself safe?"** `HttpOnly` (JavaScript can't read it), `Secure` (HTTPS only), `SameSite=Lax` or `Strict` (limits CSRF), a narrow `Path` and `Domain`, and the `__Host-` prefix to stop subdomains from setting it, which also blocks one fixation route.
- **"How would you implement per-key merging in Redis?"** Store each key as a field in a Redis hash with a companion `field:version` entry, and run the check-and-set in a Lua script so it's atomic. Or use `WATCH`/`MULTI` for optimistic transactions.
- **"What about 'remember me' for 30 days?"** Use a separate long-lived, rotating token (like the refresh tokens in question 048) that can create a new short session. Don't stretch the normal session's timeouts, so the stolen-cookie window stays small.
- **"What else should trigger regeneration?"** Any privilege change: login, logout (destroy instead), switching to an admin role, or completing two-factor authentication.
