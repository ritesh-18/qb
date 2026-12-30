# 090 · Coupon system

**Topic:** LLD, business rules, race conditions, ID generation · **Asked at:** Flipkart, Swiggy, Zomato, Myntra, Meesho, PhonePe

Build the coupon engine of a checkout: validate codes, enforce rules and per-user limits, keep a global limit safe under concurrent checkouts, and generate unique codes. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 090                # your code
npm run test:solution -- 090   # the reference solution
```

`new CouponService({ now?, reservationTtlMs? })`: `now` is an injected clock (default `Date.now`), and `reservationTtlMs` (L3) defaults to 10 minutes.

Rule failures use `CouponError` (exported) with a `code`. Programming errors (bad definitions, negative amounts) throw `RangeError`.

---

## L1 · Codes and discounts

```ts
svc.addCoupon({ code: 'DIWALI20', type: 'percent', value: 20, maxDiscount: 150 });
svc.validate('diwali20', { userId: 'u1', amount: 500 });
// { valid: true, discount: 100, finalAmount: 400 }
svc.validate('NOPE', { userId: 'u1', amount: 500 });
// { valid: false, reason: 'NOT_FOUND' }
```

- `addCoupon({ code, type, value, maxDiscount? })`:
  - Codes are case-insensitive (store them upper-case) and must match `[A-Z0-9-]`, 3 to 20 characters.
  - `percent`: `value` in `(0, 100]`. `flat`: `value > 0`. `maxDiscount`, if given, must be > 0.
  - Invalid definitions throw `RangeError`. A code that already exists (in any case) throws an `Error` containing `already exists`.
- `validate(code, { userId, amount })` returns `{ valid: true, discount, finalAmount }` or `{ valid: false, reason }`. It never changes anything.
  - Percent discount = `amount * value / 100`, **rounded to 2 decimals**, then capped at `maxDiscount`.
  - A discount is never more than `amount` (a ₹100 flat coupon on a ₹60 order gives ₹60).
  - `amount` must be a finite number ≥ 0, or `RangeError` (thrown, not returned).
  - Unknown code: `reason: 'NOT_FOUND'`.

## L2 · Rules, expiry, per-user limits

- New optional fields: `minOrder`, `startsAt`, `expiresAt`, `perUserLimit`.
- Rules are checked in this order, and the first failure is the reason:
  1. `NOT_FOUND`
  2. `NOT_STARTED`: `now() < startsAt`
  3. `EXPIRED`: `now() >= expiresAt`
  4. `MIN_ORDER`: `amount < minOrder` (exactly `minOrder` is fine)
  5. `USER_LIMIT`: this user has already used it `perUserLimit` times
  6. `EXHAUSTED` (L3)
- `redeem(code, order)` checks the same rules, records the use, and returns `{ id, code, userId, discount }`. Failures throw `CouponError`.
- `usage(code)` returns `{ total, byUser }`, counting confirmed redemptions. Unknown codes throw `NOT_FOUND`.

## L3 · Safe redemption limits and code generation

- `maxRedemptions`: the coupon can be used at most this many times in total (`EXHAUSTED`). Example: "first 100 orders get ₹100 off".
- Checkout is **two steps** with an async payment in between, so use reservations:
  - `reserve(code, order)` checks every rule and **holds a slot** in one step. It returns `{ reservationId, code, userId, discount, expiresAt }`, where `expiresAt = now() + reservationTtlMs`.
  - Held slots count against both `maxRedemptions` and `perUserLimit`, so 10 parallel checkouts for the last 3 slots give exactly 3 successful reservations.
  - `confirm(reservationId)` turns the hold into a redemption (counted in `usage`). An unknown, released or expired reservation throws `NO_RESERVATION`.
  - `release(reservationId)` gives the slot back and returns `true`, or `false` if there was nothing to release.
  - Expired reservations (`now() >= expiresAt`) stop counting automatically.
  - `redeem` is `reserve` followed by `confirm`.
- `generateCodes(count, { length = 8, prefix = '', rng = Math.random })` returns `count` distinct codes, each `prefix.toUpperCase()` followed by `length` characters from the exported `CODE_ALPHABET` (`A–Z` and `2–9` without `0`, `O`, `1`, `I`). Codes must not match any existing coupon. If fewer than `count` codes are possible, throw `RangeError`. Generated codes are not added as coupons.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
