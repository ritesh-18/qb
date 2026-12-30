# 051 · Feature flag service: Solution and analysis

## Why interviewers ask this

- **Modern teams release with flags.** Trunk-based development, gradual rollouts ("1%, then 10%, then 50%"), and instant rollback all depend on them. An SDE-2 is expected to have used flags and to understand how they work underneath.
- **The interesting part is the hashing.** "Enable for 10% of users" sounds trivial until you need the same user to get the same answer on every request and every server, without storing anything per user. Interviewers check whether you reach for `Math.random()` (wrong) or a stable hash (right), and whether you salt it with the flag key.
- **It's a precedence problem.** Kill switch, environment, targeting rules and rollout all have opinions. A clear evaluation order, plus a *reason* for every decision, is what makes the system debuggable at 2 a.m.

**At SDE-2 level, they expect you to:** implement deterministic bucketing, explain why it's stable and monotonic, define a sensible order of precedence, and discuss how flags reach thousands of servers and the risks flags bring (stale flags, untested combinations).

## The key idea

Map each (flag, user) pair to a fixed point on a 0 to 100 line. A rollout percentage is a threshold on that line:

```
bucket("new-checkout:user-42") = 68.00

0 ─────────── 10% ─────────── 50% ─────── 68 ──── 75% ────────── 100
              │                │           ▲        │
          rollout 10%      rollout 50%   user-42  rollout 75%
          → out            → out                  → in
```

Because the point never moves, raising the threshold only adds users. Nobody flips back and forth between the old and new checkout as the rollout grows. Including the flag key in the hash gives each flag its own independent ordering of users, so the same 10% of users aren't the guinea pigs for every experiment.

The evaluation order, from strongest to weakest:

```
UNKNOWN_FLAG → KILLED → ENV_OFF → RULE_MATCH (by priority) → ROLLOUT_IN / ROLLOUT_OUT → ON
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | On/off per environment | Unknown means off. Store a defensive copy. |
| L2 | Percentage rollout | SHA-256 of `flagKey:userId`, first 4 bytes, modulo 10000. Bucket < percent means in. |
| L3 | Targeting rules, kill switch, reasons | Rules sorted once in `define`. Kill state kept separately from definitions. Every path returns a reason. |

### Why not `Math.random() < 0.1`?

A user would see the new checkout on one page load and the old one on the next. Their cart could even be handled by two different code paths. You could store each user's assignment in a database, but that adds a lookup per check and grows with users times flags. A hash gives the same stability with no storage.

### Why modulo 10000 instead of 100?

It gives 0.01% granularity, so you can roll out to 0.5% of a large user base. The tiny bias from taking a 32-bit number modulo 10000 is far too small to matter.

### Why do rules come after the environment switch but before the rollout?

If prod is switched off, nothing should turn it on, including a "staff" rule. Otherwise a flag someone believes is off is actually on for some users. Rules come before the rollout because targeting is a deliberate choice ("all staff get it", "never in these regions"), while the rollout is the default for everyone else. LaunchDarkly and Unleash use broadly this order.

### Why must the kill switch survive `define`?

Kill switches are used during incidents. If a routine config sync re-defines the flag a minute later and quietly turns the broken feature back on, the incident starts again. Keeping kill state separate from the flag definition prevents that.

### Why does a missing attribute never match, even for `neq`?

A rule like "plan is not free → on" shouldn't switch the feature on for a user whose plan we simply don't know (a logged-out user, or a client that didn't send it). Treating missing data as "no match" means targeting fails safe.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function bucket(flagKey: string, userId: string): number {
  const n = createHash('sha256').update(`${flagKey}:${userId}`).digest().readUInt32BE(0);
  return (n % 10_000) / 100;
}

evaluate(key: string, ctx: EvalContext): Evaluation {
  const flag = this.flags.get(key);
  if (!flag) return { enabled: false, reason: 'UNKNOWN_FLAG' };
  if (this.killed.has(key)) return { enabled: false, reason: 'KILLED' };
  if (flag.environments[ctx.env] !== true) return { enabled: false, reason: 'ENV_OFF' };

  for (const rule of flag.rules ?? []) {             // pre-sorted by priority in define()
    if (rule.conditions.every((c) => conditionMatches(c, ctx))) {
      return { enabled: rule.serve, reason: 'RULE_MATCH', ruleId: rule.id };
    }
  }

  const pct = flag.rollout?.[ctx.env];
  if (pct === undefined) return { enabled: true, reason: 'ON' };
  const inRollout = ctx.userId === undefined ? pct >= 100 : bucket(key, ctx.userId) < pct;
  return { enabled: inRollout, reason: inRollout ? 'ROLLOUT_IN' : 'ROLLOUT_OUT' };
}

function conditionMatches(c: Condition, ctx: EvalContext): boolean {
  const actual = c.attribute === 'userId' ? ctx.userId : ctx.attributes?.[c.attribute];
  if (actual === undefined) return false;
  switch (c.op) {
    case 'eq': return actual === c.value;
    case 'neq': return actual !== c.value;
    case 'in': return Array.isArray(c.value) && c.value.includes(actual);
    case 'notIn': return Array.isArray(c.value) && !c.value.includes(actual);
  }
}
```

## Complexity

With r rules per flag and c conditions per rule:

| Operation | Time | Notes |
| --- | --- | --- |
| `define` | O(r log r) | Sorting the rules once. |
| `evaluate` / `isEnabled` | O(r · c) plus one SHA-256 | All in memory, typically a few microseconds. |
| `bucket` | O(length of key + userId) | |
| `kill` / `revive` | O(1) | |
| Space | O(flags × (envs + rules)) | No per-user state. |

## Common mistakes

1. **`Math.random()` for rollouts**, which gives a different answer on every request.
2. **Hashing only the user id.** Every flag at 10% then targets the same 10% of users, which skews experiments and concentrates risk on the same people.
3. **Non-monotonic bucketing**, for example re-hashing with the percentage in the input, so raising 20% to 50% swaps users out instead of only adding them.
4. **Letting targeting rules override the environment or kill switch**, so "off" doesn't really mean off.
5. **Evaluating rules in array order and ignoring `priority`**, or sorting unstably so equal priorities shuffle.
6. **Treating a missing attribute as matching `neq`/`notIn`**, which switches features on for anonymous users.
7. **Calling a remote flag service on every check.** Flags are read on hot paths. Evaluate locally from a cached rule set.
8. **Never removing old flags.** Every flag doubles the number of possible code paths. Track an owner and an expiry date for each one.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| on only in enabled environments | Basic behaviour. |
| unknown flag or environment is off | Safe defaults. |
| define replaces | Config updates. |
| defensive copy | Shared config objects can't change flags behind your back. |
| bucket formula and range | Byte-exact compatibility, so every server and SDK agrees. |
| roughly the requested share | The hash spreads users evenly (30% ± 2% of 10,000). |
| 0%, 100%, env switch | Boundaries, and the environment still wins. |
| raising the percentage only adds | Monotonic rollout (mistake 3). |
| different flags pick different users | Salting with the flag key (mistake 2): the overlap is about 25%, not 50%. |
| no userId, invalid percentages | Edge cases and validation. |
| first matching rule by priority | Priority order, not array order (mistake 5). |
| all conditions must match, else rollout | AND semantics and fall-through. |
| `neq`, `notIn`, missing attributes | Operators, and failing safe (mistake 6). |
| a reason for every outcome | Each row of the evaluation table. |
| environment beats rules | Mistake 4. |
| kill switch beats everything and survives redefinition | The incident scenario. |

## How to test

```bash
cd practice/sde
npm test -- 051
npx vitest 051                  # watch mode
npx vitest run 051 -t "L2"      # one level
npm run test:solution -- 051
```

## Follow-up questions to expect

- **"How do flag changes reach 2,000 servers within seconds?"** Each server's SDK keeps the full rule set in memory and evaluates locally. Changes are pushed over a streaming connection (server-sent events or WebSockets), with polling as a fallback. If the flag service goes down, SDKs keep using the last known rules, and start from a bundled default file if they have none. LaunchDarkly and Unleash both work like this.
- **"How do mobile and browser clients get flags without leaking every rule?"** Evaluate on the server for that user and send only the results (`{ newCheckout: true }`). Shipping the rules to the client would expose targeting details such as internal email domains and blocked regions.
- **"How is this related to A/B testing?"** Same bucketing, but with several variants instead of on/off, and the assignment is logged as an exposure event so results can be analysed (question 052). Keep experiment flags separate from operational kill switches, because they have different owners and lifetimes.
- **"Our 'percentage of users' is wrong for B2B: half a company sees the new UI."** Bucket by account or organisation id instead of user id. Make the bucketing attribute configurable per flag.
- **"How do you stop flag debt?"** Give every flag an owner and an expiry date, alert when a flag has been at 100% or 0% for weeks, and add a lint rule or a dashboard of stale flags. Removing a flag is a code change, so make it part of the rollout plan from the start.
- **"Who can change a production flag?"** Treat flag changes like deploys: role-based permissions (question 050), an audit log of who changed what and when, optional approvals for production, and the evaluation `reason` in logs so you can connect a change to its effect.
