# 092 · Usage metering and billing

**Topic:** backend design, money, idempotency · **Asked at:** SaaS and fintech loops (Stripe, Razorpay, Chargebee, AWS, Freshworks, Zoho)

Build the core of a usage-based billing system: record usage events safely, price them with tiers and a free quota, and turn a billing period into an invoice, including a mid-period plan change. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 092                 # your code
npm run test:solution -- 092    # the reference solution
```

All money is in **cents** (numbers). Time is a plain number (for example epoch milliseconds).

---

## L1 · Record usage events, aggregate per customer

```ts
const meter = new UsageMeter();
meter.record({ id: 'e1', customerId: 'acme', metric: 'api_calls', quantity: 10, timestamp: 1 }); // true
meter.record({ id: 'e1', customerId: 'acme', metric: 'api_calls', quantity: 10, timestamp: 1 }); // false (retry)
meter.record({ id: 'e2', customerId: 'acme', metric: 'api_calls', quantity: 5, timestamp: 2 });  // true
meter.total('acme', 'api_calls');                 // 15
meter.total('acme', 'api_calls', { from: 2 });     // 5
meter.totalsByCustomer('api_calls');              // { acme: 15 }
```

- `record(event): boolean` stores the event and returns `true`. The `id` is an **idempotency key**:
  - The same `id` with exactly the same `customerId`, `metric`, `quantity` and `timestamp` is a retry. Ignore it and return `false`.
  - The same `id` with any different field throws `IdempotencyConflictError` (exported). Nothing is stored.
- Validation, all throwing `RangeError`: empty `id`; `quantity` that is negative, `NaN` or infinite; `timestamp` that is not finite.
- `total(customerId, metric, range?)` returns the sum of `quantity`. `range` is `{ from?, to? }` and is **half-open**: `from <= timestamp < to`. A missing bound means unbounded. Unknown customers give `0`.
- `totalsByCustomer(metric, range?)` returns a plain object `{ [customerId]: total }` for customers that have at least one matching event.

## L2 · Tiered pricing and free quota

`priceUsage(quantity, { freeQuota, tiers }): number` returns the price in whole cents.

- First subtract the free quota: `billable = max(0, quantity - freeQuota)`.
- Then apply **graduated** tiers to `billable`. Each tier is `{ upTo, unitPriceCents }`. Units from the previous bound up to `upTo` are charged at that tier's price. The last tier has `upTo: null`, meaning unbounded.
  - Tiers `[{upTo:1000, 10}, {upTo:5000, 5}, {upTo:null, 1}]` and 6000 units: `1000×10 + 4000×5 + 1000×1 = 31000`.
- Round the final total with `Math.round` (prices may be fractional cents per unit).
- Throw `RangeError` for: negative or non-finite `quantity`; negative `freeQuota`; an empty tier list; a negative price; `upTo` values that are not strictly increasing; a `null` bound anywhere except the last tier; a last tier that is not `null`.

## L3 · Invoices with proration on plan change

`generateInvoice(meter, { customerId, metric, periodStart, periodEnd, planChanges }): Invoice`

- A `PricingPlan` is `{ id, baseFeeCents, freeQuota, tiers }`. `planChanges` is a list of `{ at, plan }` meaning "from time `at`, this plan applies". The list may be unsorted. If two changes have the same `at`, the one later in the input wins.
- The plan at `periodStart` is the last change with `at <= periodStart`. If there is none, throw an `Error` whose message contains `no plan`.
- Changes with `periodStart < at < periodEnd` split the period into segments. Changes at or after `periodEnd` are ignored. Never produce a zero-length segment.
- For each segment `[from, to)` with `fraction = (to - from) / (periodEnd - periodStart)`, produce an `InvoiceLine`:
  - `baseCents = Math.round(plan.baseFeeCents × fraction)`
  - `freeQuota = Math.floor(plan.freeQuota × fraction)` (the prorated quota, whole units)
  - `usageQuantity = meter.total(customerId, metric, { from, to })`
  - `usageCents = priceUsage(usageQuantity, { freeQuota: <prorated>, tiers: plan.tiers })`
- `totalCents` is the sum of `baseCents + usageCents` over all lines. Lines are in time order.
- `periodEnd <= periodStart` throws `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
