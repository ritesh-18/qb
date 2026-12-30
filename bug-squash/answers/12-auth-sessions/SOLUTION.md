# 12 · Authentication and sessions: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Turning "the session expired too early" into "these two numbers are in different units".
- **Reading unfamiliar code fast.** Four files. The service (`auth.ts`) calls the store (`store.ts`) for every state change, so half the bugs that show up in `login` live in the store.
- **Using AI critically.** Auth code is where a "works now" patch from an assistant can quietly open a security hole. Two of these bugs are security bugs with no failing test at all.
- **Explaining fixes.** Especially for the security bugs: what could an attacker do, and why does your change stop it?

What interviewers score: number of bugs fixed, whether each fix is small and in the right layer, whether you wrote a regression test for each ticket before fixing it, and whether you can explain the security impact of the two tickets.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 12`. Five failures. Group them: email casing (2), lockout (1), session timing (2).
2. **(5 min)** Read `types.ts` first. The doc comments tell you the units (`sessionTtlSeconds`, epoch **ms** clock). Then skim `auth.ts` and note each call into `store.ts`.
3. **(17 min)** Fix the failing tests one bug at a time. Run the whole suite after each.
4. **(15 min)** The two tickets. Write the failing test from the ticket (guest token reused after login; other devices still logged in after password change), then fix.
5. **(5 min)** `npm run check -- 12`, then your notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | `auth.ts` | Session TTL in seconds added to a millisecond clock |
| 2 | L1 | `auth.ts` | Session still valid at the exact expiry instant |
| 3 | L2 | `store.ts` | Email lookup not normalized |
| 4 | L2 | `store.ts` | Failure counter never reset after a successful login |
| 5 | L3 | `auth.ts` | Session fixation: guest token reused after login |
| 6 | L3 | `auth.ts` | Password change revokes sessions by email, not user id |

### Bug 1 (L1): sessions last 1.8 seconds

- **Symptom:** a session is gone 20 minutes after login. (It's actually gone after 1.8 seconds.)
- **Where:** `auth.ts`, `createSession`.
- **Root cause:** `sessionTtlSeconds` is 1800 (seconds) and `now()` is epoch **milliseconds**. Adding them gives a session that lasts 1800 ms.
- **Fix:**

```diff
-      expiresAt: now + this.config.sessionTtlSeconds,
+      expiresAt: now + this.config.sessionTtlSeconds * 1000,
```

- **How to find it:** print `expiresAt - createdAt` for a new session. You get 1800. Ask "1800 what?" Then check the units in `types.ts`. Notice the lockout code a few lines up already does `* 1000`.
- **Good prompt for the AI:** "List every place in auth.ts where a duration is added to `now()`, and the unit of each side."
- **Where AI goes wrong (the AI trap):** the most common suggestion is to change `DEFAULT_CONFIG` to `sessionTtlSeconds: 30 * 60 * 1000`. The test passes, but now the field called *seconds* holds milliseconds. The next person who sets `sessionTtlSeconds: 3600` from an env var gets a 3.6-second session. Fix the conversion where the units meet, not the config.

### Bug 2 (L1): session valid at the expiry instant

- **Symptom:** "a session ends exactly 30 minutes after login" fails. At `now === expiresAt` the session is still accepted.
- **Where:** `auth.ts`, `validate`.
- **Root cause:** `now > expiresAt` should be `now >= expiresAt`. `expiresAt` is the first instant the session is no longer valid.
- **Fix:**

```diff
-    if (this.deps.now() > session.expiresAt) {
+    if (this.deps.now() >= session.expiresAt) {
```

- **How to find it:** boundary bugs show up in tests that land exactly on a limit. Check what the comparison does at equality. Compare with the lockout check (`lockedUntil > now`), which is the same rule written the other way round.
- **Good prompt for the AI:** "At `now === session.expiresAt`, should `validate` return the session? What does the code do?"
- **Where AI goes wrong:** with bug 1 still present, an assistant may say the test is "flaky because of timing" and suggest `advance(expiresAt - createdAt + 1)`. That edits the test and hides the off-by-one. The clock is fake, so nothing here is flaky.

### Bug 3 (L2): email lookup is case-sensitive

- **Symptom:** `login('Asha@Example.in ', …)` fails for an account registered as `asha@example.in`. Also, a second account with different casing is allowed.
- **Where:** symptom in `auth.ts` (`login`, `register`). Cause in `store.ts`, `findUserByEmail`.
- **Root cause:** `createUser` stores `normalizeEmail(email)` (trim + lower-case) but `findUserByEmail` only trims. Writes and reads use different keys.
- **Fix:**

```diff
-    const id = this.userIdByEmail.get(email.trim());
+    const id = this.userIdByEmail.get(normalizeEmail(email));
```

- **How to find it:** two failing tests, one in registration and one in login, both about casing. What do they share? `findUserByEmail`. Compare the key used to write the map with the key used to read it.
- **Good prompt for the AI:** "In store.ts, compare the key used when writing `userIdByEmail` with the key used when reading it."
- **Where AI goes wrong:** it often adds `email = email.toLowerCase()` at the top of `login` in `auth.ts`. The login test passes, but `register` still allows duplicates (`Ravi@…` and `ravi@…`), and the second one silently overwrites the first in the email index. Normalize in the one function every caller uses.

### Bug 4 (L2): lockout counter never resets

- **Symptom:** 4 typos, then a successful login, then 1 more typo later: the account is locked.
- **Where:** symptom in `login`. Cause in `store.ts`, `recordSuccessfulLogin`.
- **Root cause:** the rule is "5 failures **in a row**". A successful login must reset `failedAttempts` to 0. It only updated `lastLoginAt`.
- **Fix:**

```diff
   recordSuccessfulLogin(user: User, now: number): void {
+    user.failedAttempts = 0;
     user.lastLoginAt = now;
   }
```

- **How to find it:** log `user.failedAttempts` after each call in the test. It goes 1, 2, 3, 4, 4, 5. It should drop to 0 after the success.
- **Good prompt for the AI:** "Trace `user.failedAttempts` through this test sequence, call by call."
- **Where AI goes wrong:** it may reset the counter in `login` right before `return { ok: true … }`. That works, but now the counter logic is split across two files. Or it may reset the counter when a lockout expires, which is a different rule and doesn't fix this test.

### Bug 5 (L3): session fixation

- **Symptom:** ticket SEC-118. A token obtained *before* login keeps working *after* login, now attached to the user.
- **Where:** `auth.ts`, `login`.
- **Root cause:** to keep the guest cart, login "upgrades" the existing guest session by setting its `userId`, instead of issuing a new token. An attacker who knows the guest token (planted cookie, shared computer, leaked URL) becomes logged in as the victim. This is OWASP's classic **session fixation**. The rule is: always issue a new session ID when the privilege level changes.
- **Fix:**

```diff
-    const guest = currentToken === undefined ? undefined : this.store.getSession(currentToken);
-    const session = guest ?? this.createSession(user.id);
-    session.userId = user.id;
+    if (currentToken !== undefined) this.store.deleteSession(currentToken);
+    const session = this.createSession(user.id);
```

(If the cart must survive, copy the cart data to the new session. Never keep the token.)

- **How to find it:** turn the ticket into a test: start a guest session, log in with it, assert the returned token is different and the guest token is now invalid. The doc comment on `login` already says "It is always replaced".
- **Good prompt for the AI:** "Explain session fixation. Does `login` in auth.ts protect against it? Point to the lines."
- **Where AI goes wrong:** asked to "make the guest cart survive login", assistants write exactly this bug. Asked to fix the ticket, some only change `session.token = generateToken()` on the old object. The store's map is keyed by the old token, so the old token still finds the session and the new one doesn't. Delete and create.

### Bug 6 (L3): password change doesn't log out other devices

- **Symptom:** ticket #9034. After changing the password, a stolen phone is still logged in.
- **Where:** `auth.ts`, `changePassword`.
- **Root cause:** `deleteSessionsForUser(user.email, token)` passes the email where the user id is expected. Both are strings, so TypeScript is happy, but sessions store `userId` (`u_1`), so nothing ever matches and nothing is deleted.
- **Fix:**

```diff
-    this.store.deleteSessionsForUser(user.email, token);
+    this.store.deleteSessionsForUser(user.id, token);
```

- **How to find it:** write the test from the ticket. Then check the return value of `deleteSessionsForUser`: it's 0. Look at what is being compared inside it.
- **Good prompt for the AI:** "deleteSessionsForUser returns 0 here even though the user has two sessions. What is being compared, and what values do both sides have?"
- **Where AI goes wrong:** it may suggest deleting **all** sessions (dropping `keepToken`), which logs the user out of the device they're using right now. Or it suggests changing the store to also match by email, which spreads the confusion instead of fixing the call.

## Regression tests to write

```ts
it('login from a guest session issues a new token and kills the guest token', () => {
  const { auth } = setup();
  auth.register('asha@example.in', PASSWORD);
  const guest = auth.startGuestSession();
  const res = auth.login('asha@example.in', PASSWORD, guest);
  if (!res.ok) throw new Error();
  expect(res.token).not.toBe(guest);
  expect(auth.validate(guest)).toBeNull();
});

it('password change logs out other devices only', () => {
  const { auth } = setup();
  auth.register('asha@example.in', PASSWORD);
  const laptop = auth.login('asha@example.in', PASSWORD);
  const phone = auth.login('asha@example.in', PASSWORD);
  if (!laptop.ok || !phone.ok) throw new Error();
  auth.changePassword(laptop.token, PASSWORD, 'newpass2026');
  expect(auth.validate(phone.token)).toBeNull();
  expect(auth.validate(laptop.token)).not.toBeNull();
});
```

## Using AI well in this round

1. **Give it the types file.** Units and id formats live in `types.ts`. Without them the AI guesses.
2. **Ask it to explain the security impact before it fixes.** "What can an attacker do with this?" is a better first prompt than "fix this" for any auth ticket.
3. **Ask for the smallest change in the right layer.** If the fix for an email bug is in `auth.ts` while the email map is in `store.ts`, ask why.
4. **Reject edits to tests and configs that change meaning.** Changing `sessionTtlSeconds` to hold milliseconds, or adding `+ 1` to a test, are both ways of hiding a bug.
5. **Run the full suite after each fix.** Email normalization affects register, login and lockout.
6. **Don't let it "simplify" security code.** If it suggests replacing `timingSafeEqual` with `===` because it's "simpler", say no: `===` on secrets leaks timing.
7. **Keep a fix log** with the impact of each bug. Interviewers will ask about it.

## How to test

```bash
npm test -- 12                 # visible tests against your src/
npx vitest 12                  # watch mode
npm run check -- 12            # visible tests + checks for the tickets
npm run test:solution -- 12    # reference solution
npm run check:solution -- 12   # reference solution with checks
```

## What interviewers ask afterwards

- **"How would you stop unit-mix-up bugs?"** Put the unit in every name (`ttlSeconds`, `expiresAtMs`), convert once at the boundary, or use branded types (`type Ms = number & { __unit: 'ms' }`) so `Seconds + Ms` fails to compile.
- **"Why is `timingSafeEqual` used, and why the length check?"** `===` stops at the first different byte, so response time leaks how much of a hash or token matched. `timingSafeEqual` always compares every byte. It throws if lengths differ, hence the check first (lengths of fixed-size hashes aren't secret).
- **"Where would sessions live in production?"** Redis with a TTL equal to the session lifetime (so expiry is automatic), keyed by a hash of the token. Keep a per-user set of session ids so "log out everywhere" is one lookup, not a scan.
- **"Is lockout per account enough?"** No. An attacker can lock out any user (denial of service) and can try one password against many accounts (credential stuffing). Add per-IP and per-device rate limits, exponential back-off instead of a hard lock, and CAPTCHA or OTP after a few failures.
- **"How do you prevent session fixation in general?"** Issue a new session id on every privilege change: login, logout, password change, step-up to admin. Mark cookies `HttpOnly`, `Secure`, `SameSite=Lax`, and never accept session ids from URLs.
