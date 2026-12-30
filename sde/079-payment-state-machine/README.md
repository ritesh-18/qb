# 079 · Payment processing state machine

**Topic:** state machines, idempotency, webhooks, reconciliation · **Asked at:** Razorpay, PhonePe, Paytm, Juspay, Cashfree, Stripe, Adyen, PayPal

Model a card payment the way a merchant's backend sees it: authorize, capture, refund, void. Then handle the provider's webhooks, which can arrive twice or out of order, and finally reconcile your own ledger against the provider's settlement report. All amounts are in **paise** (positive integers). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 079                  # your code
npm run test:solution -- 079     # the reference solution
```

---

## L1 · Authorize, capture, refund

```ts
const pp = new PaymentProcessor();
pp.create('pay_1', 50_000);   // { state: 'created', amount: 50000, authorizedAmount: 0, capturedAmount: 0, refundedAmount: 0 }
pp.authorize('pay_1');        // state 'authorized', authorizedAmount 50000 (money held on the card)
pp.capture('pay_1');          // state 'captured',   capturedAmount 50000 (money actually taken)
pp.refund('pay_1');           // state 'refunded',   refundedAmount 50000
```

```
 created ──authorize──► authorized ──capture──► captured ──refund──► refunded
    │                       │
    └──fail──► failed ◄─fail┤
                            └──void──► voided
```

- `create(id, amount)`: duplicate id → `Error` containing `exists`. `amount` must be a positive integer, else `RangeError`.
- `authorize(id)`, `capture(id)`, `refund(id)`, `void(id)`, `fail(id)` follow the diagram. Anything else throws `InvalidTransitionError` (exported) and changes nothing.
- Each method returns the updated `Payment` as a copy. `get(id)` returns a copy. Unknown ids throw an `Error` containing `unknown`.

## L2 · Partial amounts and idempotent webhooks

**Partial capture and refund**

- `capture(id, amount?)`: capture up to `authorizedAmount` (default: all of it). Only one capture per payment; the rest of the hold is released. More than authorized, or not a positive integer → `RangeError`.
- `refund(id, amount?, refundId?)`: allowed in `captured` or `partially_refunded`. Default amount: everything not yet refunded. More than what's left → `RangeError`. State becomes `'partially_refunded'`, or `'refunded'` once `refundedAmount === capturedAmount`. Several refunds are allowed.
- Each refund has a `refundId`: the one passed in, or `'rf_1'`, `'rf_2'`, … generated in order. Reusing an existing `refundId` → `Error`.

**Webhooks**: `handleWebhook(event): 'applied' | 'duplicate' | 'ignored'`, where `event` is `{ eventId, type, paymentId, amount?, refundId? }`. Providers deliver every webhook **at least once** and **in any order**. Never throw from this method.

1. An `eventId` you've seen before (whatever its result was) → `'duplicate'`, nothing changes.
2. Unknown `paymentId` → `'ignored'`.
3. By `type`:
   - `'payment.authorized'`: if `created`, authorize → `'applied'`; otherwise `'ignored'` (it's stale).
   - `'payment.captured'`: if `created` or `authorized`, capture `amount` (default: the full amount) → `'applied'`. If the payment is still `created`, authorize it first: a capture proves the authorization happened. An invalid amount, or any other state → `'ignored'`.
   - `'payment.failed'`: if `created` or `authorized` → `failed`, `'applied'`; otherwise `'ignored'`.
   - `'refund.succeeded'`: if its `refundId` is already known (for example, because you started that refund with `refund()`) → `'duplicate'`. Otherwise, if the payment can be refunded and the amount (default: everything left) fits → apply it as a refund with that `refundId`, `'applied'`. Otherwise `'ignored'`.

## L3 · Ledger and reconciliation

- `ledger()`: one entry for every money movement, in order. A capture adds `{ paymentId, type: 'capture', amount }`. A refund adds `{ paymentId, type: 'refund', amount, refundId }`. Authorizations, voids and failures move no money and add nothing. Webhook-driven captures and refunds are recorded exactly like API ones.
- `reconcile(report)`: `report` is the provider's list of `{ paymentId, type: 'capture' | 'refund', amount }`. Sum **both** sides per `(paymentId, type)`, then compare:
  - in the report only → `kind: 'missing_in_ledger'`
  - in the ledger only → `kind: 'missing_in_report'`
  - in both with different sums → `kind: 'amount_mismatch'`
  - equal sums → counts as matched
- Return `{ matched, discrepancies }`. Each discrepancy is `{ paymentId, type, kind, ledgerAmount, reportAmount }` (use `0` for the missing side), sorted by `paymentId`, then `type`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
