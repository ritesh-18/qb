# 078 · Cart and pricing rules engine: Solution and analysis

## Why interviewers ask this

- **Pricing bugs cost money directly.** A promotion that stacks when it shouldn't, or a rounding error repeated across millions of orders, shows up on the finance report. E-commerce interviewers ask this because their own teams have shipped these bugs.
- **It tests modelling rules as data.** Each promotion type is a small rule with its own fields. The interviewer wants to see a clean shape (a discriminated union, or a strategy per type) instead of one giant function full of `if (type === ...)` checks mixed with tax code.
- **L3 is a real optimisation problem.** "Give the customer the best allowed combination" can't be solved by applying the biggest promotion first. The interviewer wants to see you notice that, choose a correct method, and explain its cost.

**At SDE-2 level, they expect you to:** handle money as integers with deliberate rounding, keep the order of operations (line discounts → tax → cart discounts) explicit, explain why greedy selection fails, and produce output a customer-support agent could read ("why didn't my coupon apply?").

## The key idea

### A fixed pipeline

```
 lines ──► line discounts (percent, bxgy) ──► tax per line ──► cart discounts (threshold) ──► total
           capped at each line's amount       on what's left    capped at the running total
```

Writing the pipeline down first answers most of the hard questions: Is tax charged before or after the discount? (After line discounts.) Can a voucher make the total negative? (No.) Can two promotions discount the same line below zero? (No.)

### Rounding on purpose

- Discounts round **down** (`Math.floor`), so the shop never gives away more than the promotion says.
- Tax rounds to the nearest paisa (`Math.round`) **per line**, the way invoices show tax per item.

Two lines of 333 paise at 5% tax: per line, 16.65 → 17 each, so 34. On the total, 33.3 → 33. Both are defensible, but you must pick one and use it everywhere. The tests check per line.

### Best combination by trying every allowed set

With n promotions there are 2ⁿ subsets. For n ≤ 15 that's at most 32,768, and each takes microseconds to price, so brute force is fast and **provably correct**. Greedy fails:

```
 BIG (exclusive) 120,000      A 70,000      B 60,000

 Greedy: take the biggest → BIG. It's exclusive, so stop. Discount 120,000.
 Best:   A + B = 130,000.
```

The tests include this exact case.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Cart, tax | One line per SKU. Integer paise. Per-line tax rounding. `totals()` reuses the pricing function. |
| L2 | Three promotion types | A discriminated union. An `evaluate(lines, promos)` function that runs the fixed pipeline with caps. |
| L3 | Exclusive, groups, best set | Filter to applicable promotions, try every allowed subset, pick by (discount, fewer promos, earliest). Report `applied` and `rejected` with reasons. |

### Why the tie-break rules matter

Two sets can give the same discount. If the choice depended on loop order, the same cart could show different coupons on different servers, and support couldn't explain it. "Fewer promotions, then earliest listed" is deterministic, and preferring fewer promotions also drops promotions that add nothing (for example, a threshold voucher on an order that's already free).

### Explaining the result

`applied` says what was used and how much it saved. `rejected` says why the rest weren't: `not_applicable` (the cart doesn't qualify) or `not_best` (it qualified, but a better allowed combination didn't include it). That's exactly what the "Offers" section on a checkout page needs, and it saves support teams a lot of time.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function evaluate(lines: CartLine[], promos: Promotion[]): Evaluation {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const remaining = lines.map((l) => l.unitPrice * l.qty);
  for (const p of promos) {
    if (p.type === 'threshold') continue;
    lineDiscounts(p, lines).forEach((d, i) => {
      const take = Math.min(d, remaining[i]!);   // never below zero
      remaining[i]! -= take;
      ...
    });
  }
  const tax = lines.reduce((s, l, i) => s + Math.round(remaining[i]! * (l.taxRate ?? 0)), 0);
  let total = remaining.reduce((a, b) => a + b, 0) + tax;
  for (const p of promos) {
    if (p.type !== 'threshold') continue;
    const take = subtotal >= p.minSubtotal ? Math.min(p.amountOff, total) : 0;
    total -= take;
  }
  ...
}
```

```ts
const candidates = promotions.filter((p) => isApplicable(p, lines));
for (let mask = 0; mask < 1 << candidates.length; mask++) {
  const idx = /* positions of set bits */;
  const set = idx.map((i) => candidates[i]!);
  if (!compatible(set)) continue;            // exclusive alone, one per group
  const ev = evaluate(lines, set);
  if (!best || better(ev, idx, best.ev, best.idx)) best = { set, ev, idx };
}
```

## Complexity

Let L be lines and n applicable promotions.

| Operation | Time | Notes |
| --- | --- | --- |
| `Cart.add`, `setQty`, `remove` | O(1) | |
| `priceCart` with no promotions | O(L) | |
| `priceCart` with promotions | O(2ⁿ × n × L) | n ≤ 15 keeps this small. |
| Space | O(L + n) | |

## Common mistakes

1. **Floating-point money.** `0.1 + 0.2` is not `0.3`. Use integer paise.
2. **Rounding wherever it happens to be convenient.** Decide where you round and in which direction, and do it the same way everywhere.
3. **Tax on the pre-discount price.** In India, GST is generally charged on the price after a discount shown on the invoice; check the rule for your domain and state your assumption.
4. **Letting stacked discounts push a line or the total below zero.**
5. **Buy-2-get-1 bugs:** giving a free unit for every 2 bought (so 4 units → 2 free) instead of every complete group of 3.
6. **Greedy selection** (biggest promotion first). It fails with exclusive promotions and groups.
7. **Non-deterministic ties**, so the same cart gets different coupons on different requests.
8. **Silently ignoring promotions** with no explanation, which turns into support tickets.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| totals with per-line tax | The L1 contract. |
| merges SKUs, updates, removes | Cart operations and errors. |
| tax rounded per line | Mistake 2, with numbers that differ between the two methods. |
| validates lines, returns copies | Input checks and encapsulation. |
| empty cart | Edge case. |
| percent off a category | Category matching and tax after discount (mistake 3). |
| buy X get Y | Complete groups only (mistake 5), and "not applicable". |
| threshold after tax | Order of the pipeline and the description format. |
| several promotions together | Each computed on original amounts, listed in input order. |
| never below zero | Caps (mistake 4), and a promotion that adds nothing is `not_best`. |
| exclusive alone, only if better | Comparing an exclusive promotion against a combination. |
| one per group | Group rule. |
| greedy would pick wrong | Mistake 6. |
| ties | Fewer promotions, then earliest (mistake 7). |
| invalid lists | More than 15, duplicate ids, bad fields. |

## How to test

```bash
cd practice/sde
npm test -- 078
npx vitest 078                  # watch mode
npx vitest run 078 -t "L2"      # one level
npm run test:solution -- 078
```

## Follow-up questions to expect

- **"What if there are 50 promotions?"** 2⁵⁰ is far too many. First, prune: drop promotions that don't apply. Then split into independent groups (promotions that touch different lines and have no shared rules can be chosen separately). For what's left, use branch and bound (stop exploring a branch when its best possible discount can't beat the current best) or model it as an integer program. In practice, businesses also limit stacking with clear rules so the search stays small.
- **"How do you add a new promotion type without touching the engine?"** Give each type an object with `isApplicable(cart)`, `discount(cart, remaining)` and `describe()`, and register it in a map by type. That's the strategy pattern. Keep the pipeline (line → tax → cart) in the engine, because ordering is a business rule that crosses all types.
- **"Promotions change all the time. Where do they live?"** In a database or config service, with start and end times, usage limits per user and in total, and a version. Cache the active set in memory, and record on each order which promotion versions were applied, so a refund can be recalculated exactly.
- **"How do you allocate a cart-level discount back to lines for returns?"** Split it in proportion to each line's amount, and give the rounding remainder to the largest line so the parts add up exactly. When one item is returned, refund its share of the discount, not the whole voucher.
- **"Two coupons, both with a 'max one use per user' rule, applied in parallel requests."** Usage counting must be atomic: a conditional update (`UPDATE coupons SET used = used + 1 WHERE id = ? AND used < max`) or a unique `(coupon_id, user_id)` row, done when the order is placed, not when the price is shown.
