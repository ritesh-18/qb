# 092 · Usage metering and billing: Solution and analysis

## Why interviewers ask this

- **Money code has no room for "mostly right".** A double-counted event is a wrong invoice, an angry customer and possibly a refund. Interviewers want to see that you think about retries, rounding and time boundaries before you think about features.
- **It's a real system at almost every SaaS company.** AWS bills per request and per GB. Stripe Billing, Chargebee, Orb and Metronome sell usage metering as a product. Indian companies such as Razorpay, Freshworks and Zoho run subscription and usage billing for thousands of businesses.
- **It mixes three skills in one question:** idempotent ingestion (a distributed systems skill), a pricing calculation (careful arithmetic and edge cases), and time-based proration (modelling a business rule precisely).

**At SDE-2 level, they expect you to:** get idempotent recording and aggregation right quickly, write tiered pricing without off-by-one errors, and model a plan change as a split of the billing period. You should also raise production concerns on your own: late events, rounding, and why money is stored as integers.

## The key idea

Three separate layers, each simple on its own:

```
 events ──► [ meter ]  sum(quantity) per (customer, metric, [from, to))
                │
                ▼
 plan  ──► [ pricer ]  billable = max(0, qty - freeQuota) → graduated tiers → cents
                │
                ▼
 plan changes ──► [ invoicer ]  split period into segments, price each, sum
```

Graduated tiers, worked through for 6000 units:

```
 tier       range          units  price  cost
 1          0 .. 1000      1000   10     10000
 2          1000 .. 5000   4000    5     20000
 3          5000 .. ∞      1000    1      1000
                                         ─────
                                         31000
```

A plan change in the middle of the period:

```
 period  0 ─────────── 1000 ─────────────────────── 3000
 plan    │    basic     │            pro             │
 fraction     1/3                    2/3
 base fee     round(1000 × 1/3) = 333   round(3000 × 2/3) = 2000
 free quota   floor(100 × 1/3) = 33     floor(1000 × 2/3) = 666
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | record, total, totalsByCustomer | Events keyed by `id` for idempotency. Index by `(customer, metric)` so `total` doesn't scan every event. Half-open time ranges. |
| L2 | `priceUsage` with tiers and free quota | A pure function. Validate the tier list once. Subtract the quota first, then walk the tiers. Round once at the end. |
| L3 | `generateInvoice` with proration | Sort changes, find the plan at the start, cut the period at each change, and reuse L1 and L2 for each segment. |

### Why the same id with different data is an error

A retry sends the same event again, so the payload is identical. If the payload differs, two different things were given the same key. That is a bug in the producer. Silently keeping the first copy hides the bug and bills the wrong amount. Stripe's API behaves the same way: reusing an idempotency key with different parameters returns an error.

### Why half-open ranges

With `[from, to)`, consecutive periods `[0, 1000)` and `[1000, 2000)` share no instant, so an event at exactly 1000 is billed once. With closed ranges it would be billed twice, and with open ranges not at all. The invoice test puts an event exactly on the plan-change boundary for this reason.

### Rounding

Round once, at the end of each line. If you round each unit or each tier, the errors add up. Real systems store money as integers in the smallest unit (cents, paise) or as decimal types, never as floating-point rupees or dollars. The reference uses `Math.round` because the tests use simple numbers. In production you'd also pick a rounding rule (banker's rounding is common) and write it into the contract.

### Proration choices are business rules

There is no single correct proration. The README fixes one: the base fee and the free quota scale by time, and tiers do not. Other valid choices: charge the full fee of the higher plan (common for upgrades), prorate by days rather than milliseconds, or carry unused quota over. In an interview, state your rule, then implement it exactly. That's what's being tested.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
record(event: UsageEvent): boolean {
  // ...validation...
  const prev = this.byId.get(event.id);
  if (prev) {
    if (prev.customerId !== event.customerId || prev.metric !== event.metric ||
        prev.quantity !== event.quantity || prev.timestamp !== event.timestamp) {
      throw new IdempotencyConflictError(event.id);
    }
    return false;                                   // a harmless retry
  }
  // store a copy, and append to the (customer, metric) bucket
}

export function priceUsage(quantity: number, plan: Pick<PricingPlan, 'freeQuota' | 'tiers'>): number {
  validatePlan(plan);
  const billable = Math.max(0, quantity - plan.freeQuota);
  let cents = 0, lower = 0;
  for (const tier of plan.tiers) {
    if (billable <= lower) break;
    const upper = tier.upTo ?? Infinity;
    cents += (Math.min(billable, upper) - lower) * tier.unitPriceCents;
    lower = upper;
  }
  return Math.round(cents);
}

// generateInvoice: the plan at the start, then cut at every change inside the period
for (const c of changes) {
  if (c.at <= periodStart) current = c.plan;
  else if (c.at < periodEnd) boundaries.push(c);
}
for (const b of [...boundaries, { at: periodEnd, plan: current }]) {
  if (b.at > from) lines.push(buildLine(meter, customerId, metric, plan, from, b.at, periodLen));
  from = b.at; plan = b.plan;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `record` | O(1) | Map lookup plus an array push. |
| `total` | O(e) | e = events for that customer and metric. Pre-aggregate per hour or day for big volumes (see follow-ups). |
| `totalsByCustomer` | O(E) | E = all events. |
| `priceUsage` | O(t) | t = number of tiers. |
| `generateInvoice` | O(c log c + s × e) | c = plan changes, s = segments. |
| Space | O(E) | Every event is kept so invoices can be recomputed and audited. |

## Common mistakes

1. **Counting retries twice.** Without an idempotency key, any network retry inflates the bill. This is the most important part of L1.
2. **Closed time ranges.** `from <= t <= to` bills boundary events twice across periods or segments.
3. **Applying the whole quantity at one tier's price** (volume pricing) when the question asks for graduated pricing. Both exist; read the spec, and ask if it's unclear.
4. **Forgetting the free quota can exceed usage**, producing a negative price. Clamp with `max(0, ...)`.
5. **Floating-point money.** `0.1 + 0.2 !== 0.3`. Keep cents as numbers that are rounded once, or use integers or a decimal library.
6. **Assuming plan changes arrive sorted**, or ignoring the plan that was in effect before the period started.
7. **Creating a zero-length line** when a change lands exactly on `periodStart`, which shows up on the invoice as a confusing ₹0 row.
8. **Mutating the caller's event object** or storing it by reference, so later changes by the caller alter the bill. The reference stores a copy.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| sums usage per customer and metric | The basic aggregation, and that metrics don't leak into each other. |
| ignores a retried event | Idempotency, the core of safe ingestion. |
| rejects the same id with different data | A key collision is surfaced, not hidden. |
| half-open time range | Boundary events belong to exactly one range. |
| groups totals by customer | The shape needed for a "top customers" report. |
| invalid quantities and ids | Bad data is rejected at the door. |
| graduated tiers | Units across a tier boundary are split correctly, including exactly on the boundary. |
| free quota | Quota is subtracted first and never makes the price negative. |
| rounding | Fractional unit prices produce whole cents. |
| bad tier lists | Each validation rule throws `RangeError`. |
| full period on one plan | Events outside the period are excluded. |
| split at a plan change | Unsorted changes, prorated fee and quota, and an event exactly on the boundary. |
| changes after the period, change at the start | The plan lookup and no empty lines. |
| no plan / empty period | Clear errors for impossible requests. |

## How to test

```bash
cd practice/sde
npm test -- 092
npx vitest 092                  # watch mode
npx vitest run 092 -t "L2"      # one level
npm run test:solution -- 092
```

## Follow-up questions to expect

- **"Millions of events a minute. How do you ingest them?"** Put events on a durable log such as Kafka. Consumers deduplicate by id (a unique key in the database, or a dedupe store with a TTL longer than the retry window), then write per-customer, per-hour rollups. Invoices read rollups, not raw events. Keep the raw events in cheap storage for audits and disputes.
- **"An event arrives three days late, after the invoice went out."** Decide on a cutoff. Before the invoice is finalised, late events are simply included. After it, either add them to the next invoice as an adjustment line or issue a credit or debit note. Never silently change an invoice that was already sent.
- **"How do you make invoice generation itself idempotent?"** Key the invoice by `(customerId, periodStart)` with a unique constraint. A rerun finds the existing invoice instead of creating a second one. The payment charge needs its own idempotency key too.
- **"Volume pricing vs graduated pricing?"** Graduated charges each unit at its own tier's price. Volume pricing charges *all* units at the price of the tier the total lands in, which creates a cliff where using one more unit can lower the bill. Support both with a `mode` field on the plan.
- **"How do you handle currency and tax?"** Store an ISO currency code with every amount, keep amounts in the smallest unit, and never add amounts in different currencies. Tax (GST in India) is computed on the invoice subtotal by a separate component, because the rules depend on location and change over time.
- **"A customer upgrades on the 10th. Do they get the higher quota immediately?"** That's a product decision. This design prorates quota per segment. Alternatives are giving the full new quota on upgrade or charging the difference in base fee immediately, which is what many SaaS products do. Say which one you'd choose and why.
