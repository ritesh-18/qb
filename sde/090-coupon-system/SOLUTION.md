# 090 · Coupon system: Solution and analysis

## Why interviewers ask this

- **Indian e-commerce and food delivery companies ask it constantly** (Flipkart, Swiggy, Zomato, Myntra, Meesho), because coupons are where real money leaks. A bug in a coupon rule can cost a company a lot in a single sale day.
- **It tests clean rule handling.** Many independent rules (dates, minimum order, limits, caps) must be checked in a predictable order, with clear reasons for the user ("Add ₹50 more to use this coupon").
- **L3 is a concurrency question in disguise.** "First 100 users get ₹100 off" breaks if you check the count, wait for payment, and then increment. That's a check-then-act race, the most common concurrency bug in backend code.

**At SDE-2 level, they expect you to:** model coupons and usage cleanly, return reasons instead of throwing for normal invalid cases, spot the check-then-act race without being told, and explain how to make the limit safe in a real database.

## The key idea

**Check and claim in one atomic step, then confirm later.**

```
 Unsafe (check, then act):
   checkout A: count = 99 < 100 ✓ ──── await payment ──── count = 100
   checkout B: count = 99 < 100 ✓ ──── await payment ──── count = 101   ✗ over the limit

 Safe (reserve, then confirm):
   checkout A: reserve → used + held = 99 < 100 ✓, held = 1 ── await payment ── confirm
   checkout B: reserve → used + held = 100 ✗ EXHAUSTED  (immediately, before any await)
```

In Node.js, synchronous code runs to completion without interruption. So `reserve` (check every rule and record the hold, with no `await` in between) is atomic within one process. The payment `await` happens **after** the slot is held.

Reservations expire. If a user abandons checkout, their slot comes back after the TTL instead of being lost forever.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | definitions, discount maths, validate | Normalise codes to upper case. Money rounded to 2 decimals. Invalid coupon use is a **result** (`valid: false`), not an exception. |
| L2 | dates, min order, per-user limits, redeem | One private `check()` with the rules in a fixed order. `validate` wraps it into a result, `redeem` lets it throw. |
| L3 | global limit, reservations, code generation | Holds count towards limits. Expired holds are purged lazily. Codes are random from an unambiguous alphabet, deduplicated with a `Set`, with a capacity check up front. |

### Results vs exceptions

"This coupon has expired" is an expected answer, not a crash. `validate` returns it as data, so the UI can show the message. Exceptions are kept for programmer errors (negative amount, bad definition) and for `redeem`, where the caller asked for an action that can't happen.

### Why one `check()` function?

If `validate`, `redeem` and `reserve` each had their own copy of the rules, they'd drift apart, and users would see "valid" at the cart page but fail at payment. One function, one order of checks, one source of truth.

### Money

Floating point can't represent most decimal fractions exactly (`0.1 + 0.2 !== 0.3`). This solution rounds every discount to 2 decimals. Production systems store money as **integers in the smallest unit** (paise, cents) to avoid the problem entirely. Say this in the interview.

### Code generation

- **Alphabet:** dropping `0/O` and `1/I` avoids support tickets from users who typed the wrong character from a printed coupon.
- **Collisions:** generate randomly and retry on collision. With a large space (32^8 is about 10^12) collisions are rare. With a small space it degrades, so check capacity first: asking for more codes than exist must fail fast instead of looping forever.
- **Guessability:** random codes must come from a cryptographically secure generator in production (`crypto.randomInt`), or people can predict valid codes. The tests inject a seeded `rng` for determinism.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private check(code: string, order: Order): number {
  const c = this.get(code);                                            // NOT_FOUND
  const d = c.def, t = this.now();
  if (d.startsAt !== undefined && t < d.startsAt) throw new CouponError('NOT_STARTED', '...');
  if (d.expiresAt !== undefined && t >= d.expiresAt) throw new CouponError('EXPIRED', '...');
  if (d.minOrder !== undefined && order.amount < d.minOrder) throw new CouponError('MIN_ORDER', '...');
  this.purgeExpired();
  const { heldTotal, heldByUser } = /* count active reservations for this code */;
  if (d.perUserLimit !== undefined && (c.usedBy.get(order.userId) ?? 0) + heldByUser >= d.perUserLimit)
    throw new CouponError('USER_LIMIT', '...');
  if (d.maxRedemptions !== undefined && c.used + heldTotal >= d.maxRedemptions)
    throw new CouponError('EXHAUSTED', '...');
  let discount = d.type === 'percent' ? roundMoney((order.amount * d.value) / 100) : d.value;
  if (d.maxDiscount !== undefined) discount = Math.min(discount, d.maxDiscount);
  return Math.min(discount, order.amount);
}

reserve(code: string, order: Order): Reservation {
  const discount = this.check(code, order);          // no await between check and claim
  const r = { reservationId: `res_${this.nextId++}`, code: this.get(code).def.code, userId: order.userId,
              discount, expiresAt: this.now() + this.reservationTtlMs };
  this.reservations.set(r.reservationId, r);
  return { ...r };
}
```

## Complexity

Let `r` be the number of active reservations.

| Operation | Time | Notes |
| --- | --- | --- |
| `addCoupon`, `usage` | O(1) | `usage` copies the per-user map: O(users). |
| `validate`, `redeem`, `reserve` | O(r) | Counting holds. Keep per-coupon and per-user hold counters to make it O(1). |
| `confirm`, `release` | O(r) | The lazy purge. A min-heap by `expiresAt` makes it O(log r) amortised. |
| `generateCodes` | O(count · length) expected | Plus retries, which stay rare while the space is much larger than `count`. |
| Space | O(coupons + users per coupon + r) | |

## Common mistakes

1. **Check-then-act across an `await`.** The global limit is exceeded under load. This is the main point of L3.
2. **Incrementing usage in `validate`.** Users who only look at the cart use up the coupon.
3. **Reservations that never expire.** Abandoned checkouts permanently eat the limited slots.
4. **Not counting held slots towards per-user limits,** so one user can open two tabs and use a "once per user" coupon twice.
5. **A discount larger than the order,** giving a negative total.
6. **Floating-point money** without rounding (or better, integer paise).
7. **Case-sensitive codes.** `diwali20` and `DIWALI20` should be the same coupon, and creating both should fail.
8. **Unbounded retry in code generation.** Asking for more codes than the space allows loops forever.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| percent, case-insensitive, cap | Discount maths and normalisation (mistake 7). |
| flat never exceeds the order | Mistake 5. |
| rounding to 2 decimals | Mistake 6. |
| unknown codes | Invalid is a result, not an exception. |
| definition and amount validation | `RangeError` and duplicate codes. |
| start and expiry window | Inclusive start, exclusive end. |
| minimum order | The inclusive boundary. |
| per-user limit | Usage tracking and `USER_LIMIT`. |
| redeem throws, validate never redeems | Mistake 2 and error codes from `redeem`. |
| global limit | `EXHAUSTED`. |
| 10 concurrent checkouts, 3 slots | Mistake 1, with a real async gap. |
| released and expired reservations | Mistakes 3 and 4, `NO_RESERVATION`. |
| generateCodes unique and safe | Prefix, alphabet, uniqueness, `count = 0`. |
| full space, existing coupons, impossible counts | Mistake 8 and collision avoidance with stored coupons. |

## How to test

```bash
cd practice/sde
npm test -- 090
npx vitest 090                  # watch mode
npx vitest run 090 -t "L2"      # one level
npm run test:solution -- 090
```

## Follow-up questions to expect

- **"Many app servers, one database. Make the limit safe."** Use one atomic statement: `UPDATE coupons SET used = used + 1 WHERE code = $1 AND used < max_redemptions RETURNING used`. If no row comes back, it's exhausted. For per-user limits, add a unique constraint on `(code, user_id, n)` or an `INSERT ... ON CONFLICT DO NOTHING` into a usage table. The database does the locking.
- **"A flash sale: 50,000 requests per second for one coupon."** A single database row becomes a hot spot. Use Redis `DECR` on a counter (atomic and fast), or a Lua script that checks and decrements in one step. Pre-split the stock into several counters ("buckets") and pick one at random to spread the load. Reconcile with the database asynchronously.
- **"The order fails after the coupon was confirmed."** Make redemption part of the order's lifecycle: release (or refund) the coupon when the order is cancelled. Use an idempotency key (the order id) so a retried confirm doesn't count twice.
- **"Coupons with complex rules (only for new users, only on electronics, only on Fridays)."** Move rules into a list of small rule objects with a common interface (`check(ctx): Reason | null`), stored as data per coupon. Evaluate them in order. This is the specification pattern, and it lets the marketing team create coupons without a deploy.
- **"Several coupons at once (stacking)?"** Define which combinations are allowed (exclusive groups), apply them in a fixed order (for example flat after percent), and make sure the total discount is capped. Show the user the best combination automatically.
- **"How do you stop coupon abuse?"** Rate-limit validation attempts per user and per IP (to stop brute-forcing codes), use long random codes, tie single-use codes to a user, and watch for many new accounts redeeming from the same device or payment method.
