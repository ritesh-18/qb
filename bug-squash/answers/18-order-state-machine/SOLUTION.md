# 18 · Order lifecycle service: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** State machines fail in two ways: a transition that shouldn't exist, or two things happening in the wrong order. You need to see which one you're looking at.
- **Reading unfamiliar code fast.** The whole service routes every status change through one function, `transition()`. Find it first.
- **Using AI critically.** For concurrency and ordering bugs, assistants like to "make the operation idempotent" by loosening the state machine. That hides the bug and weakens the rules.
- **Explaining fixes.** "Why must the event go after the save?" and "why is check-then-act across `await` a race?" are the questions you'll be asked.

Interviewers score: number of bugs fixed, quality of each fix, whether you wrote a test for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 18`. Four failures: total, cancel, listeners, webhooks.
2. **(5 min)** Read `states.ts` (the diagram at the top is the spec) and `transition()` in `service.ts`.
3. **(10 min)** The two L1 failures. Both are one line.
4. **(12 min)** The listener and webhook failures. Both are about ordering around `await`.
5. **(15 min)** Tickets. The finance ticket: "which number limits a refund?". The double-charge ticket: follow what happens to `pay()` when a listener throws.
6. Run the full suite after every fix. One bug per commit.

## The bugs

### Bug 1 (L1): delivered orders can be cancelled

- **Symptom:** `cannot cancel an order that was already delivered`: `cancel()` succeeds.
- **Where:** `src/states.ts`, `TRANSITIONS`.
- **Root cause:** The table has `'cancelled'` in the list for `delivered`. The diagram at the top of the file doesn't. A delivered order can only be refunded (a return), not cancelled.
- **Fix:**
  ```diff
  -  delivered: ['refunded', 'cancelled'],
  +  delivered: ['refunded'],
  ```
- **How to find it:** Compare the table with the diagram. The test name says exactly which edge is wrong.
- **Good prompt for the AI:** "Compare the TRANSITIONS table in states.ts with the diagram comment above it. List any edge that's in one but not the other."
- **Where AI goes wrong:** Assistants sometimes add a special check in `cancel()` (`if (order.status === 'delivered') throw`). That works but splits the rules over two places. The table is the single source of truth.

### Bug 2 (L1): total ignores quantity

- **Symptom:** `computes the total from price and quantity` expects 139,700 paise and gets 114,800.
- **Where:** `src/pricing.ts`, `orderTotal()`.
- **Root cause:** The reduce adds `pricePaise` without multiplying by `qty`.
- **Fix:**
  ```diff
  -  return items.reduce((sum, item) => sum + item.pricePaise, 0);
  +  return items.reduce((sum, item) => sum + item.pricePaise * item.qty, 0);
  ```
- **How to find it:** The difference is 24,900, exactly one extra chai. That tells you it's quantity.
- **Good prompt for the AI:** "orderTotal returns 114800 for 2 × 24900 + 1 × 89900. Explain the difference and fix it."
- **Where AI goes wrong:** Rarely wrong here. Watch for it converting to rupees (`/ 100`) "for readability": all money in this codebase is integer paise.

### Bug 3 (L2): event emitted before the state is saved

- **Symptom:** `listeners that read the order see the new status` sees `'created'` instead of `'paid'`.
- **Where:** `src/service.ts`, `transition()`. The symptom is in a listener.
- **Root cause:** `transition()` emits the event and only then saves. A listener that loads the order (an invoice mailer, a search indexer) reads the old row. Worse, if the save fails, listeners have already acted on a change that never happened.
- **Fix:**
  ```diff
  -    await this.bus.emit({ type: `order.${to}`, orderId: order.id, status: to, at });
       await this.store.save(updated);
  +    await this.bus.emit({ type: `order.${to}`, orderId: order.id, status: to, at });
  ```
- **How to find it:** Add a log in the listener and in `store.save`. The order of the two log lines is the bug.
- **Good prompt for the AI:** "A listener on order.paid loads the order and sees status 'created'. Look at transition() in service.ts: in what order do save and emit happen, and what order should they be in?"
- **Where AI goes wrong:** A common suggestion is to put the whole order in the event payload so listeners don't need to load it. That passes the test but is a design change, and listeners that query the database (reports, other services) still see stale data. Another is adding a delay in the listener. Fix the order.

### Bug 4 (L2): duplicate webhook delivered at the same moment is applied twice

- **Symptom:** `processes a webhook once when the provider sends it twice at the same moment`: both calls return `'processed'`, two `order.paid` events, two history entries.
- **Where:** `src/service.ts`, `handleWebhook()`.
- **Root cause:** Check-then-act across `await`. The id is checked at the start but only added to `seenWebhooks` after the payment is applied. Both calls pass the check before either has finished. Both load the order while it is still `created`, so both transitions are valid.
- **Fix:**
  ```diff
       if (this.seenWebhooks.has(webhook.id)) return 'duplicate';
  +    this.seenWebhooks.add(webhook.id);
       try {
         ...
       }
  -    this.seenWebhooks.add(webhook.id);
       return 'processed';
  ```
  Claim the id **before** the first `await`. The existing `catch` already removes it on failure so a retry can run.
- **How to find it:** Sequential duplicates work (there's a passing test for that). Only concurrent ones fail. That pattern means a race. Look for an `await` between a check and the write that the check protects.
- **Good prompt for the AI:** "handleWebhook checks seenWebhooks, awaits, then adds the id. Two identical webhooks arrive concurrently. Walk through the interleaving and give the smallest fix."
- **Where AI goes wrong:** This is the **AI-trap bug**. Given the failing test, assistants often suggest allowing `paid → paid` in the state machine ("make transitions idempotent"), or catching `InvalidTransitionError` in `handleWebhook` and returning `'duplicate'`. Neither works here: both calls see `created`, so neither throws. And both weaken the rules. Another suggestion is a mutex around the whole method. That works but serialises every webhook for every order. In production the real fix is a unique constraint on the webhook id in the database (insert first, then process). The in-memory `Set` is the same idea.

### Bug 5 (L3): refunds limited by total instead of amount paid

- **Symptom:** Ticket #2231. Unpaid, cancelled orders can be refunded.
- **Where:** `src/service.ts`, `refund()`.
- **Root cause:** `refundable` is computed from `totalPaise`, which every order has, instead of `paidPaise`, which is 0 until payment. And `cancelled → refunded` is a valid transition (for paid orders that were cancelled), so nothing else stops it.
- **Fix:**
  ```diff
  -    const refundable = order.totalPaise - order.refundedPaise;
  +    const refundable = order.paidPaise - order.refundedPaise;
  ```
- **How to find it:** Write the ticket as a test: create, cancel, refund. Then ask "what number decides how much can be refunded?" In most tests paid equals total, so the bug hides.
- **Good prompt for the AI:** "refund() allows refunding a cancelled order that was never paid. Which field should limit the refundable amount: totalPaise or paidPaise?"
- **Where AI goes wrong:** A common suggestion is removing `cancelled → refunded` from the state machine. That blocks legitimate refunds for paid orders that were cancelled before shipping.

### Bug 6 (L3): a failing listener fails the operation after it committed

- **Symptom:** Ticket #2240. The SMS listener throws, `pay()` rejects, the app shows "payment failed", but the order is saved as paid. The customer pays again. Also the webhook id is released by the `catch`, so the provider's retry hits `paid → paid` and fails.
- **Where:** `src/events.ts`, `emit()`.
- **Root cause:** The comment says "A failing listener must never fail the order operation", but `emit()` doesn't catch listener errors. One listener's failure also stops the listeners after it.
- **Fix:**
  ```diff
       for (const listener of targets) {
  -      await listener(event);
  +      try {
  +        await listener(event);
  +      } catch (err) {
  +        this.failures.push({ type: event.type, error: err instanceof Error ? err.message : String(err) });
  +      }
       }
  ```
- **How to find it:** The engineering note links it to the SMS outage. Write a test with a listener that throws, call `pay()`, and check both the return and the stored status. A `failures` array that is never written to is a clue.
- **Good prompt for the AI:** "When an order.paid listener throws, pay() rejects even though the order was saved. Where should listener errors be handled so they don't fail the caller?"
- **Where AI goes wrong:** Assistants often suggest wrapping `this.bus.emit` in a try/catch inside `transition()`. It fixes `pay()`, but the other listeners still don't run after the failing one. Fix it in the bus.

## Regression tests to write

```ts
it('rejects a refund on a cancelled order that was never paid', async () => {
  const { service } = setup();
  const { id } = await service.create('cust-1', [{ ...CHAI, pricePaise: 49900 }]);
  await service.cancel(id);
  await expect(service.refund(id, 49900)).rejects.toBeInstanceOf(OrderError);
});

it('pay succeeds when a listener throws', async () => {
  const { service, bus } = setup();
  bus.on('order.paid', () => { throw new Error('SMS gateway 503'); });
  const { id } = await service.create('cust-1', [CHAI]);
  await expect(service.pay(id, { id: 'pay_1', amountPaise: 24900 })).resolves.toMatchObject({ status: 'paid' });
});
```

## Using AI well in this round

1. **Give it the spec.** Paste the diagram from `states.ts` along with the failing test. Without it, the AI has to guess which transitions are allowed.
2. **For races, ask for the interleaving.** "Show step by step what two concurrent calls do" is the most useful prompt for bug 4. Make the AI prove its fix with the same interleaving.
3. **Refuse fixes that loosen rules.** "Allow paid → paid" and "remove cancelled → refunded" both make a test pass by making the system less strict.
4. **Ask "which layer owns this?"** Listener isolation belongs to the bus. Transition rules belong to the table. Ordering of save and emit belongs to `transition()`.
5. **Check money units.** Paise everywhere. If the AI's fix divides by 100, ask why.
6. **Check it didn't touch tests or helpers.**
7. **Run the full suite after each fix.** Bugs 4 and 6 interact (the `catch` in `handleWebhook`).

## How to test

```bash
npm test -- 18                 # visible tests against src/
npm run check -- 18            # plus the hidden-style checks
npm run test:solution -- 18    # visible tests against solution/
npm run check:solution -- 18   # everything against solution/
```

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Keep the transition table as data and test it exhaustively (every pair of statuses). For races, a database unique constraint on webhook ids. For listener ordering, a transactional outbox.
- **What's a transactional outbox?** Write the state change and the event to the database in one transaction. A separate worker publishes events from the outbox table. Then an event can never exist without its state change, and vice versa.
- **The in-memory `Set` doesn't work with 3 servers. What then?** Insert the webhook id into a table with a unique key before processing (or Redis `SET NX` with a TTL). The second insert fails, so the second delivery is a duplicate.
- **Why keep money in integer paise?** Floats can't represent 0.1 exactly, so sums drift. Integers in the smallest unit are exact.
- **How would you handle a partial refund after a partial shipment?** Refunds per line item, with a refundable amount per line, and the order status derived from the lines.
