# 047 · Webhook signing and verification: Solution and analysis

## Why interviewers ask this

- **Every integration engineer meets it.** Razorpay, Stripe, GitHub, Shopify and Slack all sign webhooks, and your endpoint has to verify them. Teams that send webhooks need to sign them. Getting it wrong means anyone who finds your URL can mark orders as paid.
- **It tests security habits more than cryptography.** Nobody expects you to implement SHA-256. They want to see: HMAC instead of a plain hash, constant-time comparison, signing the raw bytes, a timestamp against replay, and a plan for rotating secrets without downtime.
- **There are subtle bugs to find.** Throwing on a short signature, verifying re-serialised JSON instead of the raw body, or recording replay ids before checking the signature are all easy to get wrong.

**At SDE-2 level, they expect you to:** write L1 and L2 correctly without looking anything up, explain *why* each rule exists (what attack it prevents), and describe a zero-downtime secret rotation.

## The key idea

**HMAC** (hash-based message authentication code) mixes a secret key into a hash. Only someone with the key can produce the right value for a given message, and changing one byte of the message changes the whole result.

```
sender                                          receiver
  signed = `${t}.${rawBody}`                      parse header → t, [v1...]
  v1 = HMAC_SHA256(secret, signed)                expected = HMAC_SHA256(secret, `${t}.${rawBody}`)
  header: t=1700000000,v1=<hex>      ───────►     timingSafeEqual(expected, v1)?    → else 'signature'
                                                  |now - t| <= 300s?                → else 'timestamp'
                                                  eventId not seen before?          → else 'replay'
```

Each check stops a different attack:

| Check | Attack it stops |
| --- | --- |
| HMAC with a secret | Forged requests, and tampering with the body. |
| Constant-time compare | Timing attacks that guess the signature byte by byte. |
| Timestamp inside the signed string | Replaying an old captured request days later. |
| Replay cache of event ids | Replaying a captured request within the 5-minute window. |

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `sign`, `verify` | Validate the format first, then compare decoded bytes with `timingSafeEqual`. Never throw from `verify`. |
| L2 | Header with timestamp | Sign `t.payload`. Check the signature before the timestamp. Tolerance in both directions. |
| L3 | Multiple secrets, replay cache | Accept any secret × any `v1`. Record ids only after successful verification, and forget them after the tolerance window. |

### Why constant-time?

`===` on strings returns as soon as two characters differ. In principle, an attacker who measures response times precisely can learn how many leading characters of their guess were right, and recover a valid signature one character at a time. Over a network this is hard but has been demonstrated in research, and the fix costs nothing. `crypto.timingSafeEqual` always compares every byte.

### Why sign the raw body?

If your framework parses JSON and you re-stringify it, whitespace and key order may change, and the signature won't match. Worse, two different byte strings can parse to the same object. Always verify the **exact bytes** received. In Express that means `express.raw({ type: 'application/json' })` on the webhook route. The unicode test shows that a single space changes the result.

### Why check the signature before the timestamp?

Both orders reject bad requests. Checking the signature first means unauthenticated callers can't learn anything about your clock or tolerance from the error. It also means a `'timestamp'` error always refers to a genuine but late request, which is a useful signal in your logs: it usually points to a slow retry queue or clock skew.

### Why record replay ids only after verification?

If you record first, an attacker can send forged requests with upcoming event ids (they are often predictable). When the real event arrives, it's rejected as a replay. Checking authenticity first prevents this cache poisoning.

### Why can the cache forget ids?

An id only needs remembering while a replay could still pass the timestamp check, so for `t + tolerance`. That keeps the cache bounded by "events per tolerance window" rather than growing forever.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

const HEX64 = /^[0-9a-fA-F]{64}$/;

export function verify(payload: string, signature: string, secret: string): boolean {
  if (typeof signature !== 'string' || !HEX64.test(signature)) return false;
  const expected = Buffer.from(sign(payload, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  return timingSafeEqual(expected, given); // both 32 bytes, so it can't throw
}

export function verifyHeader(payload, header, secret, options = {}): number {
  const { t, v1 } = parseHeader(header);                 // throws 'malformed'
  const secrets = Array.isArray(secret) ? secret : [secret];
  const signed = `${t}.${payload}`;
  const ok = secrets.some((s) => v1.some((sig) => verify(signed, sig, s)));
  if (!ok) throw new WebhookVerificationError('signature', 'no matching signature');
  const tolerance = options.toleranceSec ?? 300;
  const nowSec = Math.floor((options.now ?? Date.now)() / 1000);
  if (Math.abs(nowSec - t) > tolerance) throw new WebhookVerificationError('timestamp', '...');
  return t;
}

// WebhookVerifier.verify
const t = verifyHeader(payload, header, this.secrets, { toleranceSec: this.toleranceSec, now: this.now });
this.purge(Math.floor(this.now() / 1000));
if (this.seen.has(eventId)) throw new WebhookVerificationError('replay', `event ${eventId} already seen`);
this.seen.set(eventId, t + this.toleranceSec);
```

## Complexity

With payload size n, s secrets, k `v1` values in the header, and c cached ids:

| Operation | Time | Notes |
| --- | --- | --- |
| `sign`, `verify` | O(n) | One HMAC pass. |
| `verifyHeader` | O(s · k · n) | s and k are 1 or 2 in practice. |
| `WebhookVerifier.verify` | O(s · k · n + c) | The purge scans the cache. A min-heap or time buckets would make it cheaper. |
| Space | O(c) | Bounded by events per tolerance window. |

## Common mistakes

1. **Comparing with `===`**, which isn't constant-time.
2. **Calling `timingSafeEqual` on buffers of different lengths.** It throws a `RangeError`, which turns into a 500 error. Validate the length and format first.
3. **Verifying `JSON.stringify(req.body)`** instead of the raw body.
4. **A plain hash such as `sha256(secret + body)`** instead of HMAC. Simple hash constructions like this are open to length-extension attacks with SHA-256. HMAC is designed to avoid that.
5. **No timestamp, or a timestamp that isn't signed**, so captured requests can be replayed forever.
6. **Rejecting only old timestamps.** A far-future timestamp stays "fresh" for a long time. Use the absolute difference.
7. **Recording replay ids before verification** (cache poisoning).
8. **Rotating by swapping the secret in one step**, which fails every in-flight webhook signed with the old one.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard HMAC test vector | You're computing real HMAC-SHA256, in hex. |
| valid, tampered, wrong secret | Basic authenticity and integrity. |
| malformed signatures return false | Mistake 2: no throwing on odd lengths or non-hex input. |
| unicode and whitespace | Exact bytes are signed (mistake 3). |
| header format | Matches the specified `t=...,v1=...` layout. |
| fresh header accepted | The happy path, and the return value. |
| tolerance both directions, edge inclusive | Mistake 6, and the boundary condition. |
| malformed headers | Every parsing failure gives `'malformed'`. |
| wrong signature, moved timestamp | The timestamp is protected by the signature (mistake 5). |
| L1 signature not accepted | The signed string must include the timestamp. |
| several secrets | Rotation on the receiving side. |
| several `v1` values, unknown schemes ignored | Rotation on the sending side, and forward compatibility. |
| same event id twice | The replay cache. |
| ids forgotten after the window | Bounded memory. |
| failed requests not recorded | Mistake 7. |
| add and retire secrets | The full rotation flow (mistake 8), and you can't remove the last secret. |

## How to test

```bash
cd practice/sde
npm test -- 047
npx vitest 047                  # watch mode
npx vitest run 047 -t "L2"      # one level
npm run test:solution -- 047
```

## Follow-up questions to expect

- **"Walk me through rotating a webhook secret with zero downtime."** Add the new secret on the receiver, so it accepts both. Tell the sender to sign with both (two `v1` values). Then have it sign with only the new one. After all retries signed with the old one have expired (the sender's retry window), remove the old secret from the receiver.
- **"The replay cache is in memory, but you run 10 instances."** Use a shared store: Redis `SET evt_123 1 NX EX 300` does check-and-record atomically with expiry. Or make the handler idempotent on event id in your database, which you need anyway because providers deliver webhooks at least once.
- **"Why not just use HTTPS?"** TLS protects the connection, but it doesn't prove the caller is the provider. Anyone can make an HTTPS request to your URL. Signing proves who sent it. Mutual TLS or IP allow-lists are alternatives, but they're harder to operate, and IP ranges change.
- **"Would you use asymmetric signatures instead?"** Ed25519 or RSA signatures mean the receiver holds only a public key, so a leak on the receiver side can't be used to forge messages, and one key can serve many receivers. The cost is key management and slower verification. Some providers use this approach. For one-to-one integrations, HMAC is simpler.
- **"How should the endpoint respond on failure?"** Return 400 or 401 quickly without details, and log the error code internally. For valid requests, return 2xx quickly and process asynchronously. Providers retry on timeouts, which creates duplicates.
- **"The provider's clock is 10 minutes off."** You'd see `'timestamp'` errors for genuine requests. Monitor that error rate. NTP should keep clocks within milliseconds, so this is rare, but a tolerance of a few minutes absorbs normal skew and retry delays.
