# 047 · Webhook signing and verification

**Topic:** API security, cryptography basics · **Asked at:** Razorpay, Stripe, Cashfree, Shopify, GitHub, Twilio, and any backend that sends or receives webhooks

When a payment provider calls your `/webhooks` endpoint saying "payment captured", how do you know the request really came from them, wasn't changed on the way, and isn't an old request being replayed? You sign it with a shared secret. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 047                # your code
npm run test:solution -- 047   # the reference solution
```

Use `node:crypto` (`createHmac`, `timingSafeEqual`). No other libraries.

---

## L1 · Sign and verify with HMAC-SHA256

```ts
const sig = sign('{"id":"evt_1"}', 'whsec_123');   // 64-char lowercase hex
verify('{"id":"evt_1"}', sig, 'whsec_123');         // true
verify('{"id":"evt_2"}', sig, 'whsec_123');         // false
```

- `sign(payload, secret)` returns the HMAC-SHA256 of the UTF-8 payload as **lowercase hex**.
- `verify(payload, signature, secret)` returns `true` only if the signature matches.
  - The comparison must be **constant-time** (`timingSafeEqual`), not `===`.
  - It must **never throw**: an empty, short, long or non-hex signature returns `false`. (Watch out: `timingSafeEqual` throws if the two buffers have different lengths.)

## L2 · Timestamped header and replay window

The header format (the same idea as Stripe's `Stripe-Signature` header):

```
t=1700000000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
```

- `createSignatureHeader(payload, secret, timestampSec)` signs the string `` `${timestampSec}.${payload}` `` and returns `t=<timestampSec>,v1=<hex>`.
- `verifyHeader(payload, header, secret, { toleranceSec = 300, now = Date.now })` returns the timestamp (in seconds) or throws a `WebhookVerificationError` with a `code`:
  - `'malformed'`: parsing fails. Split on `,`, then each part on its first `=`. `t` must be all digits. There must be a `t` and at least one `v1`.
  - `'signature'`: no `v1` value matches the signed string. Check this **before** the timestamp.
  - `'timestamp'`: `|nowSeconds - t| > toleranceSec`, where `nowSeconds = Math.floor(now() / 1000)`. Exactly `toleranceSec` apart is still fine. Timestamps too far in the future are rejected too.
- Because the timestamp is inside the signed string, an attacker can't take an old request and change `t` to look fresh.

## L3 · Key rotation and a replay cache

- **Rotation:** `secret` may be an array. A header is valid if **any** `v1` signature in it matches **any** secret. `createSignatureHeader` with an array of secrets emits one `v1=` per secret, in order. Parts with other keys (such as `v0=`) are ignored.
- `new WebhookVerifier({ secrets, toleranceSec = 300, now = Date.now })`. It throws an `Error` containing `secret` if `secrets` is empty.
  - `verify(payload, header, eventId)` runs `verifyHeader` with the current secrets, then rejects an `eventId` it has already accepted with code `'replay'`.
  - Only record an `eventId` **after** the signature and timestamp checks pass.
  - Remember an id until `t + toleranceSec` (seconds). After that, the timestamp check would reject the request anyway, so the id can be forgotten. Remove expired ids whenever `verify` or `cacheSize` is called.
  - `cacheSize()` returns the number of ids remembered.
  - `addSecret(secret)` and `removeSecret(secret)`. Removing the last remaining secret throws an `Error` containing `last secret`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
