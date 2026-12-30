# 048 · JWT encode and verify

**Topic:** authentication, security, tokens · **Asked at:** almost every backend loop that touches login (Flipkart, Swiggy, CRED, Atlassian, Okta, Auth0), and as a follow-up in "design an auth service" rounds

Build JSON Web Tokens (JWTs) from scratch with HS256, validate their time claims, and then build refresh-token rotation with theft detection. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 048                # your code
npm run test:solution -- 048   # the reference solution
```

Use `node:crypto` only. No JWT libraries.

---

## L1 · HS256 sign and verify

A JWT is three base64url segments joined by dots: `header.payload.signature`.

```ts
const token = signJwt({ sub: 'user-7', role: 'admin' }, 's3cret');
verifyJwt(token, 's3cret');   // { sub: 'user-7', role: 'admin' }
verifyJwt(token, 'wrong');    // throws JwtError with code 'invalid_signature'
```

- `base64urlEncode(stringOrBuffer)`: standard base64, then `+` → `-`, `/` → `_`, and trailing `=` removed. Strings are UTF-8.
- `base64urlDecode(str)` returns a `Buffer`. Characters outside `A-Z a-z 0-9 - _`, or an impossible length (length % 4 === 1), throw `JwtError('malformed', ...)`.
- `signJwt(payload, secret)`:
  - header is exactly `JSON.stringify({ alg: 'HS256', typ: 'JWT' })` (in that key order),
  - payload is `JSON.stringify(payload)`,
  - signature is HMAC-SHA256 of `` `${headerB64}.${payloadB64}` `` with the secret, base64url encoded.
  - The output must match the well-known example on jwt.io for the same input.
- `verifyJwt(token, secret)` returns the payload object, or throws `JwtError` with a `code`, checking in this order:
  1. not exactly three segments, or the header isn't a base64url JSON **object**: `'malformed'`
  2. header `alg` isn't `'HS256'` (including `'none'`): `'unsupported_alg'`
  3. signature doesn't match (compare in constant time): `'invalid_signature'`
  4. payload isn't a JSON object: `'malformed'`

## L2 · Time claims and clock skew

- `signJwt(payload, secret, { expiresInSec, now })`: when `expiresInSec` is given, set `iat = floor(now() / 1000)` and `exp = iat + expiresInSec`. Without it, the payload is signed as given.
- `verifyJwt(token, secret, { now = Date.now, clockSkewSec = 0 })`, after the signature check. Let `t = floor(now() / 1000)`:
  - If `exp`, `nbf` or `iat` is present but not a number: `'malformed'`.
  - `exp` present and `t >= exp + skew`: `'expired'` (a token is invalid **at** its `exp` second).
  - `nbf` present and `t < nbf - skew`: `'not_before'`.
  - `iat` present and `iat > t + skew`: `'invalid_iat'`.

## L3 · Refresh token rotation with reuse detection

Access tokens are short-lived JWTs. Refresh tokens are long-lived, opaque random strings kept on the server. Each use gives a new one, and the old one becomes invalid.

`new RefreshTokenService({ ttlSec, now?, generateToken? })`. `generateToken` defaults to 32 random bytes as base64url. The tests inject a predictable one.

- `issue(userId)` starts a new **family** (one per login/device) and returns `{ token, familyId, userId, expiresAt }`, where `expiresAt = now() + ttlSec * 1000`.
- `rotate(token)` returns a new token in the **same family** with a fresh expiry, and marks the old one used. It throws `RefreshTokenError` with a `code`, checking in this order:
  1. unknown token: `'invalid'`
  2. the family was revoked: `'revoked'`
  3. the token was **already used**: revoke the whole family, then throw `'reuse_detected'`
  4. `now() >= expiresAt`: `'expired'`
- After a reuse, every token in that family (including the newest one) fails with `'revoked'`. Other families of the same user keep working.
- `revokeFamily(familyId)` is logout for one session.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
