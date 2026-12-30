# 048 · JWT encode and verify: Solution and analysis

## Why interviewers ask this

- **Nearly every API uses JWTs**, and many teams use them without understanding them. Interviewers want to know whether you can explain what a JWT guarantees (the server signed this, and it hasn't changed) and what it doesn't (secrecy, because the payload is only encoded, not encrypted, and revocation).
- **It has famous vulnerabilities.** The `alg: none` bypass and algorithm confusion (RS256 vs HS256) affected real libraries. Knowing to fix the algorithm on the server side is a strong signal.
- **Refresh token rotation is current best practice** (recommended in the OAuth 2.0 Security Best Current Practice and implemented by Auth0, Okta and others). Reuse detection shows you think about stolen tokens, not just valid ones.

**At SDE-2 level, they expect you to:** implement sign and verify without a library, list the validation checks in a sensible order, and explain the access-token/refresh-token split and how logout works when tokens are stateless.

## The key idea

```
header  = base64url({"alg":"HS256","typ":"JWT"})          eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
payload = base64url({"sub":"1234567890",...})             eyJzdWIiOiIxMjM0NTY3ODkwIiwi...
sig     = base64url(HMAC_SHA256(secret, header + "." + payload))

token   = header.payload.sig
```

Verification recomputes `sig` from the first two segments and compares. Anyone can **read** the payload (it's only base64), but nobody without the secret can **change** it.

Verification order matters:

```
shape → header JSON → alg is HS256? → signature matches? → payload JSON → exp / nbf / iat
                         │                   │
             reject before trusting   don't parse or act on claims
             anything the token says  until the signature is proven
```

Refresh token rotation forms a chain per login:

```
login ─► rt-1 ──rotate─► rt-2 ──rotate─► rt-3        (family fam-1)
                 │
attacker stole rt-1 and uses it later ─► rt-1 is already used ─► revoke fam-1
                                          rt-3 (held by the real user) now fails too → user logs in again
```

The server can't tell whether the attacker or the user presented the old token, so it ends the whole family. Either way the stolen token chain becomes useless.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | base64url, HS256 sign and verify | The server decides the algorithm. Constant-time compare. Parse the payload only after the signature passes. |
| L2 | `exp`, `nbf`, `iat`, clock skew | Integer seconds. `exp` is exclusive. Skew is applied in the lenient direction for each claim. |
| L3 | Refresh tokens with families | Opaque random tokens stored as hashes. Single use. Reuse revokes the family. |

### Why reject `alg: none` explicitly?

Early JWT libraries read `alg` from the header and did what it said. A token with `"alg":"none"` and an empty signature was accepted as valid, so anyone could become admin. The fix is to decide the algorithm on the server (here, only HS256 is allowed) and ignore what the token claims. The same rule prevents algorithm confusion, where an attacker switches RS256 to HS256 and signs with the server's *public* key as the HMAC secret.

### Why is `exp` exclusive and skew lenient?

The JWT spec (RFC 7519) says the token must not be accepted **on or after** `exp`. Servers' clocks differ by a few seconds, so libraries allow a small leeway: accept slightly after `exp`, slightly before `nbf`, and an `iat` slightly in the future. Keep skew small (seconds, not minutes). It extends every token's life.

### Why opaque refresh tokens and not JWTs?

Refresh tokens need to be revocable and single-use, so the server has to keep state about them anyway. A random string keyed in a database is simpler and reveals nothing. Storing a **hash** of the token means a leaked database dump can't be used directly, the same reasoning as for passwords (but a fast hash is fine here because the token has 256 bits of randomness).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function verifyJwt(token: string, secret: string, options: VerifyOptions = {}): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) throw new JwtError('malformed', 'expected three segments');
  const [head, pay, sig] = parts as [string, string, string];

  const header = parseJson(head);
  if (header.alg !== 'HS256') throw new JwtError('unsupported_alg', `alg ${String(header.alg)} is not allowed`);

  const given = base64urlDecode(sig);
  const expected = hmac(`${head}.${pay}`, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new JwtError('invalid_signature', 'signature does not match');
  }

  const payload = parseJson(pay) as JwtPayload;
  // ... type-check exp/nbf/iat
  const now = Math.floor((options.now ?? Date.now)() / 1000);
  const skew = options.clockSkewSec ?? 0;
  if (payload.exp !== undefined && now >= payload.exp + skew) throw new JwtError('expired', 'token has expired');
  if (payload.nbf !== undefined && now < payload.nbf - skew) throw new JwtError('not_before', 'token not yet valid');
  if (payload.iat !== undefined && payload.iat > now + skew) throw new JwtError('invalid_iat', 'issued in the future');
  return payload;
}

rotate(token: string): IssuedRefreshToken {
  const rec = this.tokens.get(hash(token));
  if (!rec) throw new RefreshTokenError('invalid', 'unknown refresh token');
  if (this.revoked.has(rec.familyId)) throw new RefreshTokenError('revoked', 'token family has been revoked');
  if (rec.used) {
    this.revoked.add(rec.familyId);
    throw new RefreshTokenError('reuse_detected', 'refresh token reuse detected; family revoked');
  }
  if (this.now() >= rec.expiresAt) throw new RefreshTokenError('expired', 'refresh token expired');
  rec.used = true;
  return this.mint(rec.userId, rec.familyId);
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `signJwt`, `verifyJwt` | O(n) | n = token length. One HMAC and a few base64 passes. |
| `issue`, `rotate`, `revokeFamily` | O(1) | Map and set lookups (plus one SHA-256 of a short token). |
| Space | O(tokens issued) | Used and expired records should be purged by a background job. |

## Common mistakes

1. **Trusting the header's `alg`**, which allows the `none` and algorithm-confusion attacks.
2. **Comparing signatures with `===`**, which isn't constant-time.
3. **Using regular base64.** `+`, `/` and `=` break in URLs and headers, and tokens from other libraries won't verify.
4. **Reading claims before verifying the signature**, for example logging `sub` or choosing a key based on unverified data.
5. **Putting secrets or personal data in the payload.** It's readable by anyone who has the token.
6. **Long-lived access tokens with no revocation.** A stolen 30-day JWT works for 30 days. Keep access tokens short (minutes) and use refresh tokens for the long session.
7. **Refresh tokens that never rotate**, so theft goes unnoticed forever.
8. **Milliseconds vs seconds.** `exp` is in seconds. `Date.now()` is in milliseconds. Mixing them makes tokens expire in 1970 or in the year 50,000.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| base64url encoding | `-`, `_`, no padding (mistake 3). |
| jwt.io example | Byte-exact compatibility with every other JWT library. |
| round trip | Basic sign and verify. |
| tampered payload, wrong secret | The core guarantee. |
| `alg: none` and RS256 rejected | Mistake 1. |
| malformed tokens | Wrong segment count, bad characters, invalid JSON, a non-object payload. |
| `expiresInSec` sets `iat`/`exp` | Seconds from an injected clock (mistake 8). |
| expired exactly at `exp` | The boundary from the spec. |
| `nbf` | Not-yet-valid tokens. |
| future `iat` | Tokens minted with a wrong clock. |
| clock skew | Leeway in the right direction for each claim. |
| non-numeric claims | Type validation. |
| rotate within a family | Each rotation gives a new token, same family. |
| separate families per login | Device-level sessions. |
| reuse revokes the family | Theft detection: both the old and newest tokens stop working. |
| other families unaffected | Revocation is scoped to one session. |
| unknown and expired | Basic validation. |
| `revokeFamily` | Logout. |

## How to test

```bash
cd practice/sde
npm test -- 048
npx vitest 048                  # watch mode
npx vitest run 048 -t "L2"      # one level
npm run test:solution -- 048
```

## Follow-up questions to expect

- **"How do you log a user out if JWTs are stateless?"** Keep access tokens short (5 to 15 minutes) and revoke the refresh token family, so the user is out within one access-token lifetime. For immediate logout, keep a denylist of `jti` (token ids) or a per-user "tokens issued before X are invalid" timestamp, checked in a fast cache like Redis. That adds back some state, which is the trade-off.
- **"HS256 or RS256?"** HS256 uses one shared secret, so every service that verifies can also mint tokens. RS256 or ES256 lets the auth server keep the private key while other services verify with a public key (published as a JWKS, a JSON Web Key Set, with `kid` in the header to choose the key). For microservices, asymmetric keys are usually the better choice.
- **"How do you rotate the signing key?"** Add a `kid` (key id) to the header. Publish the new key, start signing with it, and keep accepting the old key until all tokens signed with it have expired.
- **"Where should a browser store tokens?"** An `HttpOnly`, `Secure`, `SameSite` cookie is safe from JavaScript (and so from XSS theft), but needs CSRF protection. `localStorage` is readable by any script on the page. Many teams keep the access token in memory and the refresh token in an HttpOnly cookie.
- **"What about the race when two browser tabs refresh at once?"** Both send the same refresh token. The second looks like reuse and logs the user out. Fixes include a short grace period during which the previous token may be reused once (returning the same new token), or having the client coordinate refreshes across tabs.
- **"Should a JWT replace server sessions?"** Not always. Server sessions (question 049) are easy to revoke and keep the token small. JWTs help when many services need to verify identity without calling a central store. Many systems combine both: a session at the edge, and short JWTs between internal services.
