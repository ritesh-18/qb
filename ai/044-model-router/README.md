# 044 · Model Router

**Topic:** routing requests between models · **Why it matters:** sending every request to the biggest model is slow and expensive, and sending everything to the smallest one hurts quality. A router picks the cheapest model that can do the job, and keeps spend inside a budget.

Build a router across three model tiers: rules first, then escalation when the answer isn't confident, then a daily budget. Write your code in `src/index.ts`. Models and the clock are injected mocks.

```bash
npm test -- 044
npm run test:solution -- 044
```

Tiers, from cheapest to most capable: `'small' < 'medium' < 'large'` (exported as `TIERS`).

---

## L1 · Route by rules

```ts
const router = new ModelRouter(
  [
    { name: 'code', tier: 'large', when: { keywords: ['stack trace', 'refactor'] } },
    { name: 'tiny', tier: 'small', when: { maxLength: 20 } },
  ],
  'medium',
);
router.route('Please refactor this');  // { tier: 'large', rule: 'code' }
router.route('hi');                    // { tier: 'small', rule: 'tiny' }
router.route('Explain photosynthesis to a ten-year-old'); // { tier: 'medium', rule: null }
```

- `new ModelRouter(rules, defaultTier, opts?)`.
- `route(prompt)` checks rules **in order** and returns the first match as `{ tier, rule: rule.name }`, or `{ tier: defaultTier, rule: null }`.
- A rule matches when **all** of its conditions hold:
  - `minLength` / `maxLength`: `prompt.length` (characters), both inclusive.
  - `keywords`: at least one keyword appears as a whole word or whole phrase, case-insensitive. Split both the prompt and the keyword into words with `/[\p{L}\p{N}]+/gu`, then look for the keyword's words as a consecutive run in the prompt's words. So `'STACK   TRACE:'` matches `'stack trace'`, but `'mysqlish'` does not match `'sql'`.
- A rule with an empty `when` matches every prompt.

## L2 · Confidence-based escalation

- `complete(prompt, models)` where `models: Record<Tier, (prompt) => Promise<{ text, confidence }>>`.
- Start at the routed tier. Call that model. If `confidence >= minConfidence` (option, default `0.7`), stop. Otherwise move up one tier and try again. Never go below the routed tier.
- If a model **throws**, treat it like a low-confidence answer and escalate. If the `large` tier throws, the promise rejects with that error.
- If no tier is confident, return the `large` tier's answer.
- Resolve to `{ text, tier, confidence, attempts, cost, budgetLimited }` where `text`/`tier`/`confidence` come from the last answer received and `attempts` lists every tier called, in order. Without L3 options, `cost` is `0` and `budgetLimited` is `false`.

## L3 · Daily budget

- Options: `costPerCall: { small?, medium?, large? }` in dollars (missing tiers cost 0), `dailyBudget` in dollars (default `Infinity`), and `now: () => number` (default `Date.now`).
- A "day" is a UTC day: `Math.floor(now() / 86_400_000)`. Spend resets to 0 when the day changes.
- A tier is **affordable** if `spentToday + costPerCall[tier] <= dailyBudget` (allow for floating-point rounding).
- Every call made adds its cost to the day's spend, even if the model then throws.
- **Starting tier:** if the routed tier isn't affordable, step down to the largest affordable tier below it. If none is affordable, reject with `BudgetExceededError`.
- **Escalation:** if the next tier isn't affordable, stop and return the current answer with `budgetLimited: true`. If there is no answer yet (the tiers so far threw), reject with `BudgetExceededError`.
- `cost` in the result is the total for this request. `spentToday()` returns the current day's spend.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
