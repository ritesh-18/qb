# 045 · Token Cost Tracker: Solution and analysis

## Why interviewers ask this

- **Every LLM product team gets asked "where is the money going?"** Providers bill per token, with different prices for input, output and cached input, and output tokens usually cost several times more than input tokens. Finance wants spend per customer, product wants spend per feature, and engineering wants to know which prompt grew. Tools like Helicone, Langfuse and LiteLLM's spend tracking exist to answer exactly this.
- **Runaway cost is a real incident type.** An agent stuck in a tool loop, a retry storm, or a prompt that accidentally includes a whole document can burn through a monthly budget in hours. Alerts and a hard stop are the safety net.
- **It's a small but realistic LLD problem:** a pure function, an aggregator with grouping and sorting, and an observer pattern for alerts, with careful edge cases.

**What's expected from a 2-year AI engineer:** price math that handles cached tokens, validation before mutation, clean grouping, alerts that fire exactly once, and a clear explanation of why the guard runs before the call while `record` runs after it.

## The key idea

Cost is a pure function of usage and price. Everything else is bookkeeping around it.

```
           before the call                     after the call
request ──► guard(tenant, estimate) ──► LLM ──► record({tenant, feature, usage})
               │ over budget?                          │
               ▼                                       ▼
        BudgetExceededError                 rows[tenant,feature] += ...
                                            spent[tenant] += cost
                                            fire thresholds crossed (once each)
```

Worked example with `small` at $1 / $4 / $0.10 per million (input / output / cached input):

```
input 1,000,000 of which cached 800,000, output 0
uncached: 200,000 × 1    / 1e6 = 0.20
cached:   800,000 × 0.10 / 1e6 = 0.08
total                           = 0.28 dollars
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `computeCost` | Pure function, cached tokens are a subset of input, validate everything. |
| L2 | Aggregation | One row per (tenant, feature); compute cost first so a bad event changes nothing. |
| L3 | Budgets | Thresholds fire once, lowest first; `guard` before the call, `record` after; reset re-arms alerts. |

**Why `guard` and `record` are separate.** You don't know the real cost until the provider returns usage. So you check an *estimate* before calling (prompt tokens are known, output can be estimated from `max_tokens`) and record the *actual* usage after. If you only blocked inside `record`, the expensive call would already have happened.

**Why `record` never refuses.** The money is already spent. Refusing to record it makes the books wrong and hides overspend from the next `guard` check.

**Alerts fire once.** Without the `fired` set, every request after 80% would send another "you've used 80%" email. A single big event can cross several thresholds, so loop over all of them in ascending order. Thresholds already passed when a budget is set are marked fired, so setting a budget mid-month doesn't produce a burst of stale alerts.

**Validate before mutating.** `record` computes the cost first. If the model is unknown, the error is thrown before any counter changes, so totals stay consistent.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function computeCost(usage: Usage, pricing: PricingTable): number {
  const price = pricing[usage.model];
  if (!price) throw new Error(`unknown model: ${usage.model}`);
  const cached = usage.cachedInputTokens ?? 0;
  checkCount('inputTokens', usage.inputTokens);
  checkCount('outputTokens', usage.outputTokens);
  checkCount('cachedInputTokens', cached);
  if (cached > usage.inputTokens) throw new RangeError('cachedInputTokens cannot exceed inputTokens');
  const cachedRate = price.cachedInputPerMillion ?? price.inputPerMillion;
  return ((usage.inputTokens - cached) * price.inputPerMillion + cached * cachedRate
    + usage.outputTokens * price.outputPerMillion) / 1_000_000;
}

private checkAlerts(tenant: string, spent: number): void {
  const b = this.budgets.get(tenant);
  if (!b) return;
  for (const t of b.thresholds) {          // sorted ascending
    if (b.fired.has(t) || spent < t * b.limit) continue;
    b.fired.add(t);
    for (const l of this.listeners) l({ tenant, threshold: t, spent, limit: b.limit });
  }
}

guard(tenant: string, estimatedCost = 0): void {
  const b = this.budgets.get(tenant);
  if (!b) return;
  const spent = this.spentByTenant.get(tenant) ?? 0;
  if (spent >= b.limit || spent + estimatedCost > b.limit) {
    throw new BudgetExceededError(`tenant ${tenant} would exceed its budget of ${b.limit}`);
  }
}
```

## Complexity

- `computeCost`: O(1).
- `record`: O(1) plus O(T) for T thresholds.
- `total`, `byTenant`: O(tenants). `byFeature`: O(rows). `report`: O(rows × log rows).
- Space: O(tenants × features).

## Common mistakes

1. Charging cached tokens on top of input tokens instead of as part of them, which double-counts.
2. Forgetting that output tokens are priced differently from input tokens.
3. Mutating totals before validating the event, so an unknown model leaves half-updated counters.
4. Firing the same alert on every request after the threshold.
5. Only checking the budget after the call, which can't prevent the overspend.
6. Refusing to record usage once over budget, which hides real spend.
7. Summing money as floats in a long-running system without thinking about it. Use integer micro-dollars (or a decimal library) when the numbers go to invoices.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| input and output rates; zero usage | The basic formula. |
| cached tokens at cached rate; default cached rate | Cached input is a discounted subset. |
| unknown model; negative counts; cached > input | Bad data fails loudly and specifically. |
| record returns cost; totals; by feature | Grouping is correct. |
| report sort and per-row counts | Rows aggregate calls and tokens, sorted by cost. |
| bad event changes nothing | Validation before mutation. |
| thresholds fire once, in order, several per event | Alert semantics. |
| guard: exact limit allowed, over limit blocked, zero estimate after limit | Hard stop boundaries. |
| no budget, never blocked | Budgets are opt-in. |
| custom thresholds; reset re-arms | Billing periods work. |

## How to test

```bash
cd practice/ai
npm test -- 045
npx vitest 045                  # watch mode
npx vitest run 045 -t "L2"      # one level
npm run test:solution -- 045
```

## Follow-up questions to expect

- **"How do you estimate cost before the call?"** Count the prompt tokens with the model's tokenizer, assume the worst case for output (`max_tokens`), and multiply by the price. Then reconcile with real usage afterwards.
- **"This runs on many servers. How do you enforce a budget?"** Store spend in a shared, atomic counter (Redis `INCRBY` on integer micro-dollars, or a database row updated in a transaction). Reserve the estimate before the call and settle the difference afterwards. Accept that concurrent requests can overshoot by a little.
- **"Where does the pricing table come from?"** Config that's versioned and dated, because providers change prices. Store the price version with each event so old reports can be recomputed.
- **"How do you find which prompt change increased cost?"** Tag every event with feature, prompt version and model, and chart cost per request over time grouped by those tags. A jump lines up with a deploy.
- **"What should happen to the user when the hard stop triggers?"** A clear message and a fallback: a cheaper model, a cached answer, or a queue. For paying customers you'd usually alert the account team before blocking.
