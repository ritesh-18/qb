# 13 · In-process event bus

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the typed event bus inside a food-delivery backend. When an order is placed or paid, the bus tells the kitchen, the SMS sender, the ledger and the fraud check. Handlers can be async; `emit` runs them one after another in priority order and a failing handler must not stop the rest. `waitFor` lets a request wait (with a timeout) for an event such as `payment:confirmed`.

Quick tour of `src/`:

- `types.ts`: `Handler`, `Listener`, `EmitResult`, `BusOptions` (`maxListeners`, `onError`, `onWarning`).
- `errors.ts`: `TimeoutError` and `describeError`.
- `listeners.ts`: `ListenerRegistry`, which stores listeners per event, sorted by priority.
- `bus.ts`: `EventBus`: `on`, `once`, `off`, `emit`, `waitFor`, `listenerCount`, `eventNames`.

## Your job
1. Run `npm test -- 13`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 13` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Several tests in `tests/` fail. Start there.

### From customers and support

> **Incident INC-2291 (on-call, order-tracking service):** "Memory on the tracking pods grows by about 200 MB a day until they are OOM-killed, roughly every 4 days. A heap snapshot shows a `Map` with ~1.4 million keys like `order:58213:status`, each pointing to an empty array. Each order's tracking page subscribes to its own event and unsubscribes when the customer closes the page."

> **Ticket #7710 (payments team):** "Since we started using `bus.waitFor('payment:confirmed', 30_000)` in checkout, the logs are full of `Possible listener leak: 11 listeners for "payment:confirmed"`, and the count keeps climbing during the day. It only happens on days with lots of UPI timeouts. We're sure we don't call `on` anywhere for this event."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 13                # visible tests against src/
npx vitest 13                 # watch mode
npm run check -- 13           # visible tests + hidden-style checks
npm run test:solution -- 13   # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/13-event-bus/SOLUTION.md). It contains spoilers.
