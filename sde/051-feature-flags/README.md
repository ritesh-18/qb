# 051 · Feature flag service

**Topic:** release engineering, hashing, configuration · **Asked at:** Swiggy, Zomato, Flipkart, Uber, Atlassian, and teams that run LaunchDarkly, Unleash, Flagsmith or an in-house flag system

Feature flags let you ship code switched off, then turn it on for some users, some regions, or a percentage of traffic, and turn it off again instantly without a deploy. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 051                # your code
npm run test:solution -- 051   # the reference solution
```

---

## L1 · Boolean flags per environment

```ts
const ff = new FeatureFlags();
ff.define({ key: 'new-checkout', environments: { dev: true, staging: true, prod: false } });
ff.isEnabled('new-checkout', { env: 'dev' });   // true
ff.isEnabled('new-checkout', { env: 'prod' });  // false
```

- `define(flag)` stores a flag, replacing any flag with the same `key`. Store a **copy**: later changes to the object you were given must have no effect.
- `isEnabled(key, { env })` is `true` only if `flag.environments[env] === true`.
- An unknown flag, or an environment that isn't listed, is off.

## L2 · Percentage rollout with stable hashing

- `flag.rollout` optionally maps an environment to a percentage from 0 to 100. A value outside that range makes `define` throw a `RangeError`.
- `bucket(flagKey, userId)` returns a number in `[0, 100)`, computed exactly like this:
  1. SHA-256 of the string `` `${flagKey}:${userId}` `` (use `node:crypto`),
  2. read the first 4 bytes of the digest as a big-endian unsigned integer (`readUInt32BE(0)`),
  3. take that modulo 10000 and divide by 100. For example, `bucket('new-checkout', 'user-42')` is `68`.
- If the environment is enabled and has a rollout percentage `p`, the user is in when `bucket(key, userId) < p`. 0 means nobody, 100 means everybody. With no rollout for that environment, the flag is simply on.
- The same user always gets the same answer. Raising the percentage only adds users. Different flags pick different users (the flag key is part of the hash).
- With no `userId` in the context, only `p >= 100` is on.
- The environment switch still applies: if `environments[env]` isn't `true`, the flag is off whatever the rollout says.

## L3 · Targeting rules, kill switch and reasons

- `flag.rules` is a list of `{ id, priority, conditions, serve }`.
  - Rules run in ascending `priority` (lower first). Equal priorities keep their order in the array. Rule ids within a flag must be unique (`Error` containing `duplicate`).
  - A rule matches when **all** of its conditions match. The first matching rule decides: the flag is `serve`.
  - A condition is `{ attribute, op, value }` with `op` one of `eq`, `neq`, `in`, `notIn` (`in`/`notIn` take an array). The attribute is read from `ctx.attributes`, except that the attribute name `userId` reads `ctx.userId`.
  - If the attribute is missing, the condition **doesn't match**, whatever the operator.
  - If no rule matches, fall through to the L2 rollout.
- `kill(key)` forces a flag off everywhere. It throws an `Error` containing `unknown flag` for an unknown key. The kill stays in force even if the flag is defined again later. `revive(key)` lifts it.
- `evaluate(key, ctx)` returns `{ enabled, reason, ruleId? }`. Check in this order:

| Step | Result |
| --- | --- |
| flag not defined | `{ enabled: false, reason: 'UNKNOWN_FLAG' }` |
| killed | `{ enabled: false, reason: 'KILLED' }` |
| environment not enabled | `{ enabled: false, reason: 'ENV_OFF' }` |
| a rule matches | `{ enabled: rule.serve, reason: 'RULE_MATCH', ruleId }` |
| rollout set for this env | `{ enabled, reason: 'ROLLOUT_IN' \| 'ROLLOUT_OUT' }` |
| otherwise | `{ enabled: true, reason: 'ON' }` |

- `isEnabled(key, ctx)` is `evaluate(key, ctx).enabled`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
