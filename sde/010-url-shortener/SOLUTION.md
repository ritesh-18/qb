# 010 · URL shortener service: Solution and analysis

## Why interviewers ask this

- **It's the most famous system design question**, because it's small enough to finish and has real depth: code generation, storage, read-heavy traffic, caching, analytics and abuse.
- **In a coding round, it tests service design in miniature:** a clean API, validation at the boundary, typed errors, idempotency and clear rules for edge cases. These are the things that separate an SDE-2 from a junior engineer, more than the algorithm.
- **The follow-ups go deep:** how to generate unique codes across many servers, how to make redirects fast, how to count clicks without slowing redirects down.

**At SDE-2 level, they expect you to:** produce a working, well-structured core quickly, explain why a counter plus base62 beats hashing or random codes (and the trade-offs), handle aliases and collisions correctly, and scale the design out in discussion.

## The key idea

**A counter, written in base62, is a short unique code.**

```
counter    base62
1          '1'
61         'z'
62         '10'
3,843      'zz'
1,000,000  '4C92'
```

Base62 uses `0-9 A-Z a-z`, which are all safe in URLs. With 7 characters you get 62⁷, about 3.5 trillion codes. Since the counter never repeats, codes never collide with each other, so there's no "generate, check, retry" loop.

The alternatives each have a problem:

- **Hash the URL** (MD5 or SHA-256, take the first 7 characters): the same URL always gets the same code, but different URLs can collide, so you still need to check and handle collisions.
- **Random codes:** hard to guess, but collisions become likely as the table fills, and every insert needs a uniqueness check.
- **Counter:** no collisions and the shortest codes, but codes are guessable and in order (someone can walk through all your links), and you need a counter that's shared across servers.

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | base62 codes, `shorten`, `resolve` | A counter and a `code → link` map. |
| L2 | validation, aliases, collisions, idempotency | Normalise with `new URL`. A `url → code` map for idempotency. Aliases share the code namespace, so the counter skips taken codes. |
| L3 | expiry, daily clicks, per-user limits | `expiresAt` on each link with lazy expiry. Per-day counters per code. A sliding log per user. |

### Validate at the boundary

`new URL()` does the hard parsing. Checking the protocol matters for security: a short link that redirects to `javascript:...` or `data:...` can be used to attack whoever clicks it. Real services also check destinations against malware and phishing lists, such as Google Safe Browsing.

### One namespace for aliases and generated codes

Aliases and generated codes live in the same map, because a short URL `sho.rt/abc` must mean one thing. Two rules keep this safe: an alias can't take a code that's already in use, and the counter skips any code an alias has already taken. With a counter starting at `decodeBase62('abc')` and an alias `abc` already created, the next generated code is `abd`.

### Idempotency, and its scope

Returning the same code for the same URL saves space and makes retries safe. It's a product decision, though. A product with accounts might scope it per user instead, because each user wants their own click statistics. Here, idempotency is global and only applies to generated codes. Say this out loud in an interview.

### Why the rate limit is checked first

Validation and storage cost work. A user who sends thousands of invalid URLs should still be limited, so the limit is checked before anything else, and every attempt counts.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
shorten(url: string, opts: ShortenOptions = {}): string {
  if (opts.userId !== undefined) this.checkRate(opts.userId);
  const normalized = normalizeUrl(url);                       // throws InvalidUrlError
  const expiresAt = opts.ttlMs === undefined ? Infinity : this.now() + opts.ttlMs;

  if (opts.alias !== undefined) {
    if (!ALIAS_RE.test(opts.alias)) throw new InvalidAliasError(`invalid alias: ${opts.alias}`);
    const existing = this.live(opts.alias);
    if (existing) {
      if (existing.url === normalized) return opts.alias;
      throw new AliasTakenError(`alias already in use: ${opts.alias}`);
    }
    this.links.set(opts.alias, { url: normalized, expiresAt, generated: false });
    return opts.alias;
  }

  const known = this.byUrl.get(normalized);
  if (known !== undefined && this.live(known)) return known;  // idempotent

  let code: string;
  do { code = encodeBase62(this.counter++); } while (this.links.has(code));   // skip aliases
  this.links.set(code, { url: normalized, expiresAt, generated: true });
  this.byUrl.set(normalized, code);
  return code;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `shorten` | O(L + R) | L = URL length (parsing). R = the user's calls in the window (the rate-limit log). Skipping alias collisions is rare. |
| `resolve` | O(1) | Plus a counter update. |
| `clicks` | O(days) | Copies the per-day record. |
| `encodeBase62` | O(log₆₂ n) | 7 characters for trillions of links. |
| Space | O(links + days with clicks + recent calls per user) | |

## Common mistakes

1. **Hashing the URL and ignoring collisions.**
2. **Letting an alias overwrite an existing code**, or the counter producing a code an alias already has. Both send users to the wrong page.
3. **No protocol check**, which makes the shortener a tool for `javascript:` attacks.
4. **Comparing URLs without normalising them**, so `Example.com` and `example.com` get different codes.
5. **Throwing a plain `Error` for everything.** Callers need different responses: 400 for a bad URL, 409 for a taken alias, 429 for a rate limit. Typed errors map cleanly to HTTP status codes.
6. **Using local time for daily stats.** Servers in different time zones then disagree. Use UTC and convert for display.
7. **Returning the internal stats object**, which lets callers change your data. Return a copy.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| base62 round trips | Exact encoding, including 0, 61, 62 and the largest safe integer. |
| codes from the counter | `startCounter` 62 gives `'10'`, then `'11'`. |
| short codes | One million links need only 4 characters. |
| rejects invalid and non-http urls | Mistake 3. |
| same url, same code | Idempotency after normalisation (mistake 4). |
| alias rules | Format, idempotent repeat, and taken by another URL. |
| generated codes skip aliases | Mistake 2, with an exact expected code. |
| an alias can't take over a generated code | Mistake 2, the other direction. |
| expiry | The boundary, and a new code after expiry. |
| clicks per UTC day | A click at 23:00 and one at 01:00 land on different days (mistake 6). |
| clicks() returns a copy | Mistake 7. |
| per-user rate limit | Exact `retryAfterMs`, other users unaffected, recovers after the wait. |

## How to test

```bash
cd practice/sde
npm test -- 010
npx vitest 010                  # watch mode
npx vitest run 010 -t "L2"      # one level
npm run test:solution -- 010
```

## Follow-up questions to expect

- **"Many servers need to share the counter."** Give each server a range: a central service (or a database row updated with `UPDATE ... RETURNING`) hands out blocks of, say, 10,000 numbers, and each server uses its block from memory. If a server dies, a few unused numbers are lost, which doesn't matter. ZooKeeper or etcd can manage the ranges. A Snowflake-style ID (question 009) also works, at the cost of longer codes.
- **"Codes are guessable. Is that a problem?"** Sometimes. People shorten private documents. To make codes unguessable but still collision-free, scramble the counter with a reversible function (for example multiply by a large number that shares no factor with 62⁷, modulo 62⁷, or a small block cipher) before encoding. Each counter value still maps to exactly one code.
- **"Redirects must be fast and reads outnumber writes heavily."** Put a cache (Redis, or a CDN at the edge) in front of the `code → url` lookup. Links rarely change, so they cache very well. Choose between HTTP 301 (permanent: browsers cache it, so later clicks never reach you and you lose analytics) and 302 (temporary: every click reaches you).
- **"How do you count billions of clicks without slowing redirects?"** Don't write to the database on the redirect path. Send a click event to a queue (Kafka, Kinesis) and aggregate it asynchronously into per-day counters in a store built for analytics. The redirect only reads.
- **"What storage would you use?"** A key-value store keyed by code fits well (DynamoDB, Cassandra, or a sharded relational table with the code as primary key). The data is simple, lookups are by exact key, and you need to scale horizontally. Keep a separate index on URL only if you need idempotency.
