# 12 · Authentication and sessions

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the login service for a food-delivery app. Users register with an email and password (hashed with scrypt), log in to get a session token, and get locked out for 15 minutes after 5 wrong passwords in a row. Visitors who haven't logged in get a guest session (it holds their cart), which is replaced when they log in.

Quick tour of `src/`:

- `types.ts`: `User`, `Session`, `AuthConfig` (note the units), `AuthDeps` (clock, token and salt generators), `AuthError`.
- `passwords.ts`: `hashPassword`, `verifyPassword`, `isStrongEnough`.
- `store.ts`: `AuthStore`, the in-memory users and sessions, plus failure counting.
- `auth.ts`: `AuthService`: register, login, validate, logout, change password.

## Your job
1. Run `npm test -- 12`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 12` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Several tests in `tests/` fail. Start there.

### From customers and support

> **Security report SEC-118 (from a bug bounty researcher):** "I opened the site on a shared computer at a cyber café and copied the session cookie the site gave me before logging in. Then I let the victim log in on that computer. My copied cookie now gives me full access to the victim's account, orders and saved addresses."

> **Ticket #9034 (customer, Bengaluru):** "My phone was stolen. I logged in on my laptop and changed my password straight away, but the thief can still see my orders on the phone. The app says 'all other devices are logged out after a password change'."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 12                # visible tests against src/
npx vitest 12                 # watch mode
npm run check -- 12           # visible tests + hidden-style checks
npm run test:solution -- 12   # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/12-auth-sessions/SOLUTION.md). It contains spoilers.
