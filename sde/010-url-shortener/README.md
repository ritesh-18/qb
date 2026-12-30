# 010 · URL shortener service

**Topic:** API and service design, encoding, validation · **Asked at:** the classic system design question (Google, Amazon, Microsoft, Flipkart, Meesho), and a common "build the core in code" machine-coding round

Build the core of a service like bit.ly: turn long URLs into short codes and back, then add the features a real product needs. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 010                # your code
npm run test:solution -- 010   # the reference solution
```

---

## L1 · Base62 codes from a counter

```ts
const s = new UrlShortener();
const code = s.shorten('https://example.com/a/very/long/path'); // '1'
s.resolve(code);    // 'https://example.com/a/very/long/path'
s.resolve('nope');  // undefined
```

- Export `encodeBase62(n: number): string` and `decodeBase62(s: string): number` using the alphabet `0-9`, then `A-Z`, then `a-z` (`61` → `'z'`, `62` → `'10'`, `0` → `'0'`). Negative or non-integer input to `encodeBase62`, and an empty string or unknown character to `decodeBase62`, throw a `RangeError`.
- `new UrlShortener({ startCounter? })`. The counter starts at `startCounter` (default 1). Each new short code is `encodeBase62(counter)`, and then the counter goes up by 1.
- `shorten(url)` returns the code. `resolve(code)` returns the URL, or `undefined` for an unknown code.

## L2 · Validation, aliases, collisions, idempotency

- **Validation:** parse the URL with `new URL(url)`. If parsing fails, or the protocol isn't `http:` or `https:`, throw `InvalidUrlError`. Store and return the normalised form, `new URL(url).href` (so `https://Example.com/page` is stored as `https://example.com/page`).
- **Idempotency:** shortening the same normalised URL again (without an alias) returns the **same** code, as long as that code is still live.
- **Custom aliases:** `shorten(url, { alias })` uses the alias as the code. An alias must match `/^[A-Za-z0-9_-]{3,30}$/`, otherwise throw `InvalidAliasError`.
  - If the alias already points to the **same** URL, return it (idempotent).
  - If the alias is already used for a different URL, or it's equal to a generated code that's already in use, throw `AliasTakenError`.
- **Collisions:** when the counter produces a code that's already taken by an alias, skip it and use the next counter value.

## L3 · Expiry, click analytics, rate limits

- `new UrlShortener({ now? })` (default `Date.now`). `shorten(url, { ttlMs })` makes the link expire at `now() + ttlMs`. An expired link behaves as if it doesn't exist: `resolve` returns `undefined`, its stats are dropped, and shortening the same URL again gives a **new** code.
- **Analytics:** every successful `resolve` counts a click for that code on the current **UTC** day (`new Date(now()).toISOString().slice(0, 10)`, like `'2026-01-15'`). `clicks(code)` returns a copy of `{ [day]: count }`, or `{}` for an unknown code.
- **Rate limit per user:** `new UrlShortener({ rateLimit: { max, windowMs } })`. Every `shorten` call that passes a `userId` counts against that user, checked first, before any validation. If the user already made `max` calls within the last `windowMs` (a call at time `ts` counts while `now - ts < windowMs`), throw a `RateLimitError` whose `retryAfterMs` is `oldestCallInWindow + windowMs - now`. Calls without a `userId` are never limited.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
