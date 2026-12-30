# 045 · Token Cost Tracker

**Topic:** LLM cost accounting · **Why it matters:** LLM bills grow quietly. One tenant with a runaway agent loop, or one feature with a huge prompt, can cost more than everything else together. You need to know who spent what, warn early, and stop before the bill arrives.

Build a cost calculator, then per-tenant and per-feature aggregation, then budgets with alerts and a hard stop. Write your code in `src/index.ts`.

```bash
npm test -- 045
npm run test:solution -- 045
```

---

## L1 · Cost from usage and a pricing table

```ts
const pricing = { small: { inputPerMillion: 1, outputPerMillion: 4, cachedInputPerMillion: 0.1 } };
computeCost({ model: 'small', inputTokens: 2_000, outputTokens: 500 }, pricing); // 0.004 dollars
```

- `computeCost(usage, pricing)` returns dollars:
  `((input - cached) × inputPerMillion + cached × cachedRate + output × outputPerMillion) / 1,000,000`.
- `cachedInputTokens` (default 0) is the part of `inputTokens` served from the provider's prompt cache. `cachedRate` is `cachedInputPerMillion`, or `inputPerMillion` if that's missing.
- Unknown model: throw an `Error` whose message contains `"unknown model"`.
- Negative or non-finite token counts, or `cachedInputTokens > inputTokens`: throw a `RangeError`.

## L2 · Aggregate by tenant and feature

- `new CostTracker(pricing)`.
- `record({ tenant, feature, usage })` computes the cost, adds it to the totals and returns it. If `computeCost` throws, the error propagates and **nothing** is recorded.
- `total()`: all spend. `byTenant()`: `{ [tenant]: dollars }`. `byFeature(tenant?)`: `{ [feature]: dollars }`, across all tenants or for one tenant (unknown tenant gives `{}`).
- `report()` returns one row per (tenant, feature): `{ tenant, feature, calls, inputTokens, outputTokens, cost }`, sorted by `cost` descending, then tenant, then feature (alphabetical).

## L3 · Budget alerts and a hard stop

- `setBudget(tenant, limit, thresholds = [0.5, 0.8, 1])`. `limit` must be `> 0`, or throw a `RangeError`. Thresholds are fractions of the limit.
- `onAlert(listener)` registers a listener. After each `record`, every threshold whose line (`threshold × limit`) the tenant's spend has reached (`>=`) and that hasn't fired yet fires **once**, lowest first, with `{ tenant, threshold, spent, limit }`. One event can fire several thresholds.
- Thresholds already passed when `setBudget` is called don't fire later.
- `guard(tenant, estimatedCost = 0)` throws `BudgetExceededError` if the tenant has a budget and either its spend is already `>= limit` or `spend + estimatedCost > limit`. Call it **before** making an LLM call. Tenants without a budget are never blocked.
- `record` always records (the call already happened), even past the limit.
- `remaining(tenant)`: `max(0, limit - spend)`, or `Infinity` with no budget.
- `resetPeriod()` starts a new billing period: clears all spend and report rows, and re-arms every alert. Budgets stay.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
