# 079 · Payment processing state machine: Solution and analysis

## Why interviewers ask this

- **Payments punish sloppy state handling.** Capturing twice charges the customer twice. Missing a webhook leaves an order unpaid when the money was taken. Fintech companies (Razorpay, PhonePe, Juspay, Stripe) ask this question because these are the incidents their engineers deal with.
- **It's the best place to test idempotency.** Networks retry. Providers send webhooks "at least once". The interviewer wants to hear you say "every external input must be safe to apply twice" before they ask, and then show how.
- **Reconciliation is how money systems stay honest.** Every day, finance compares what the company thinks happened with what the bank or provider says happened. Building a small version shows you understand that your database is not automatically the truth.

**At SDE-2 level, they expect you to:** model states and amounts explicitly, reject invalid transitions without side effects, make webhooks idempotent and order-tolerant, and explain reconciliation and what you'd do with each kind of discrepancy.

## The key idea

### Authorize vs capture

**Authorize** asks the card issuer to *hold* money; nothing is moved yet. **Capture** actually takes it. Hotels and e-commerce sites authorize at booking or checkout and capture when they ship or check you out, sometimes for less (one item was out of stock). That's why partial capture exists, and why a `void` (release the hold) is only possible before capture.

### Amounts as their own fields

The state alone isn't enough. `partially_refunded` doesn't tell you *how much* is left. So the payment keeps `authorizedAmount`, `capturedAmount` and `refundedAmount`, and the rules are checks on those numbers:

```
 capture:  0 < amount ≤ authorizedAmount         (once)
 refund:   0 < amount ≤ capturedAmount − refundedAmount
 state:    refundedAmount === capturedAmount ? 'refunded' : 'partially_refunded'
```

### Two layers of idempotency

```
 webhook ─► seen eventId? ──yes──► 'duplicate'
              │ no
              ▼
        refund.succeeded with a known refundId? ──yes──► 'duplicate'
              │ no
              ▼
        valid for the current state? ──no──► 'ignored'
              │ yes
              ▼
          apply ─► 'applied'
```

- **eventId** catches the provider re-sending the same event.
- **refundId** catches the *same business action* arriving through a different event: you called the refund API (and recorded it), and later the provider's `refund.succeeded` webhook tells you about it again with a new `eventId`.

### Forward-only for out-of-order events

If `payment.captured` arrives before `payment.authorized`, the capture still proves the authorization happened, so apply both. When the late `payment.authorized` finally arrives, the payment is already past that state, so it's `'ignored'`. Events never move a payment backwards.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Basic transitions | One `expect(id, allowedStates, action)` guard used by every method. Validate first, then mutate. |
| L2 | Partial amounts, webhooks | Amount fields with explicit limits. A set of seen event ids and a set of refund ids. Webhooks never throw. |
| L3 | Ledger, reconciliation | Append-only ledger written only by `capture` and `refund`, so API and webhook paths can't drift apart. Reconcile by summing per `(paymentId, type)`. |

### Why `handleWebhook` never throws

A webhook handler that throws returns an error status to the provider, which then retries, which throws again. You get a retry storm for an event that will never be valid. Return a result instead (`'ignored'`), log it, and return 200 to the provider. Only throw (return 5xx) for **your own** temporary failures, such as the database being down, because then a retry might succeed.

### Why the ledger is written in exactly two places

Both the API (`capture()`) and the webhook path call the same `capture` and `refund` methods, and only those methods write ledger entries. If the webhook path had its own "update state" code, one day someone would forget to write the ledger entry there, and reconciliation would show money the system doesn't know about.

### Why sum before comparing

You might record two partial refunds (500 + 250) while the provider's report shows one line of 750, or the reverse. Comparing totals per `(paymentId, type)` makes reconciliation independent of how either side splits its rows.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private expect(id: string, allowed: PaymentState[], action: string): Payment {
  const p = this.payment(id);
  if (!allowed.includes(p.state)) throw new InvalidTransitionError(`cannot ${action} a payment that is ${p.state}`);
  return p;
}

refund(id: string, amount?: number, refundId?: string): Payment {
  const p = this.expect(id, ['captured', 'partially_refunded'], 'refund');
  const left = p.capturedAmount - p.refundedAmount;
  const amt = amount ?? left;
  checkAmount(amt);
  if (amt > left) throw new RangeError(`cannot refund ${amt}, only ${left} left`);
  ...
  p.refundedAmount += amt;
  p.state = p.refundedAmount === p.capturedAmount ? 'refunded' : 'partially_refunded';
  this.entries.push({ paymentId: id, type: 'refund', amount: amt, refundId: rid });
}
```

```ts
handleWebhook(e: WebhookEvent): WebhookResult {
  if (this.seenEvents.has(e.eventId)) return 'duplicate';
  this.seenEvents.add(e.eventId);
  const p = this.payments.get(e.paymentId);
  if (!p) return 'ignored';
  switch (e.type) {
    case 'payment.captured': {
      if (p.state !== 'created' && p.state !== 'authorized') return 'ignored';
      ... // validate amount first, so an invalid event changes nothing
      if (p.state === 'created') this.authorize(p.id);
      this.capture(p.id, e.amount);
      return 'applied';
    }
    ...
  }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `create`, `authorize`, `capture`, `refund`, `void`, `fail`, `get` | O(1) | |
| `handleWebhook` | O(1) | Set lookups. |
| `ledger` | O(E) | E = ledger entries. |
| `reconcile` | O(E + R + K log K) | R = report rows, K = distinct keys (the sort). |
| Space | O(payments + events seen + E) | The seen-event set grows forever here. In production it gets a TTL (see follow-ups). |

## Common mistakes

1. **Storing only a state, not amounts**, so you can't tell how much is left to refund.
2. **Allowing a second capture** or a refund above what was captured.
3. **Processing a webhook twice** because there's no event-id check. The classic double refund.
4. **Throwing on stale webhooks**, which makes the provider retry forever.
5. **Moving state backwards** when a late event arrives (`captured` → `authorized`).
6. **Recording the same refund twice**: once from the API call and again from its webhook.
7. **Writing ledger entries in a different code path** from the state change, so they drift apart.
8. **Partially applying an invalid event** (for example, authorizing first and then rejecting the capture amount).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| happy path | All L1 transitions with amounts. |
| void and fail | The other end states. |
| skipped and backwards transitions | The guard, and no change after a failure. |
| validates ids and amounts, copies | Input checks and encapsulation. |
| partial capture and refunds | Amount fields and limits (mistakes 1 and 2). |
| capture limits | Over-authorization, zero, and only one capture. |
| same eventId twice | Event-level idempotency (mistake 3). |
| out-of-order events | A capture implies authorization; late events ignored, never thrown (mistakes 4 and 5). |
| refund via API then webhook | refundId-level idempotency (mistake 6). |
| ledger entries | Only money movements, in order, with refund ids. |
| clean reconciliation | Summing per key handles different splits. |
| discrepancies | All three kinds, the zero on the missing side, and sorting. |
| webhook-driven ledger | Webhooks write the ledger exactly once (mistake 7). |
| empty reconcile | Edge case. |

## How to test

```bash
cd practice/sde
npm test -- 079
npx vitest 079                  # watch mode
npx vitest run 079 -t "L2"      # one level
npm run test:solution -- 079
```

## Follow-up questions to expect

- **"How do you make your own API idempotent?"** Clients send an `Idempotency-Key` header (Stripe's API popularised this). Store the key with the request hash and the response. A retry with the same key returns the stored response without repeating the action. A different request with the same key is rejected. Keep keys for a limited time, say 24 hours.
- **"The seen-event set grows forever."** Store processed event ids in a database table with a unique constraint and a retention period longer than the provider's retry window (often a few days). Insert the event id in the **same transaction** as the state change, so a crash can't leave you having applied an event without recording it, or the reverse.
- **"Why a double-entry ledger?"** Real payment systems record each movement as two entries that sum to zero (for example, debit "customer receivable", credit "merchant balance"). Any bug that creates or loses money shows up immediately as accounts that don't balance. The ledger is append-only: mistakes are fixed with new correcting entries, never by editing old ones.
- **"What do you do with each discrepancy?"** `missing_in_ledger`: you missed a webhook or a crash lost an update; fetch the payment from the provider's API and apply it. `missing_in_report`: often just timing (it settles tomorrow), so wait a day before alerting. `amount_mismatch`: fees, currency conversion or a real bug; flag it for finance. Every discrepancy should open a tracked item, not just a log line.
- **"Two webhooks for the same payment arrive on two servers at the same time."** Serialise per payment: a row lock (`SELECT … FOR UPDATE`), an optimistic `version` check, or a queue partitioned by payment id (Kafka partition key) so one consumer handles all events for a payment, in order.
