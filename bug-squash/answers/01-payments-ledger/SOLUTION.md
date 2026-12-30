# 01 · Payments ledger: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Can you go from a red test to a root cause without guessing? Do you reproduce, narrow down, then fix?
- **Reading unfamiliar code fast.** Four files and about 420 lines. You need a mental map in five minutes: where money is parsed, where it's moved, where state is stored.
- **Using AI critically.** The assistant will happily make a red test green in the wrong place. The interviewer watches whether you accept its first answer or check it.
- **Explaining fixes.** "Why was this wrong, and why is your change the smallest correct fix?"

What interviewers score: how many bugs you fixed, the quality of each fix (root cause, not symptom), whether you wrote a regression test for the tickets, and how you used the AI (did you give it context, did you check its work, did you notice when it was wrong).

## Suggested approach for the 45 minutes

1. **(3 min)** Run `npm test -- 01`. Write down the failing test names. Group them by area: money, ledger, refunds, transfers.
2. **(5 min)** Map the code. `index.ts` → `payments.ts` → `ledger.ts`/`charges.ts` → `money.ts`. Note the key facts: amounts are integer paise, `ChargeStore` returns copies, `post()` checks that legs balance.
3. **(20 min)** Fix the visible failures, smallest first. One bug per commit. Re-run the whole suite after each fix.
4. **(12 min)** The two tickets. For each, write a failing test first (copy the setup from the visible tests), then fix.
5. **(5 min)** Run `npm run check -- 01`. Write your one-line notes.

## The bugs

| # | Level | Area | File |
| --- | --- | --- | --- |
| 1 | L1 | Rupee parsing loses a paisa | `money.ts` |
| 2 | L1 | Negative amounts accepted | `money.ts` |
| 3 | L2 | Refunds can exceed the charge | `payments.ts` (because of how `charges.ts` works) |
| 4 | L2 | Late entries break balances and statements | `ledger.ts` |
| 5 | L3 | Idempotency key ignored on retry | `payments.ts` |
| 6 | L3 | Full refund shows "partially refunded" | `payments.ts` |

### Bug 1 (L1): rupee parsing loses a paisa

- **Symptom:** `parseRupees('19.99')` returns `1998`. The "charges a price entered in rupees" test is 1 paisa off.
- **Where:** `money.ts`, `parseRupees`.
- **Root cause:** `19.99` can't be stored exactly as a binary float. `19.99 * 100` is `1998.9999999999998`, and `Math.floor` throws the `.9999` away.
- **Fix:**
  ```diff
  -  return Math.floor(Number(cleaned) * 100);
  +  return Math.round(Number(cleaned) * 100);
  ```
  The regex already limits input to two decimals, so the true value is always a whole number of paise and the float error is tiny. Rounding to the nearest integer is exact here. A stricter fix splits the string on `.` and parses rupees and paise as integers, which never touches floats at all. Either is fine; say which one you chose and why.
- **How to find it:** Read the failure (`expected 1998 to be 1999`). An off-by-one-paisa result on a decimal input is the classic sign of float truncation. Confirm in a REPL: `19.99 * 100`.
- **Good prompt for the AI:** "`parseRupees('19.99')` returns 1998. Here's the function. Explain exactly why, then give the smallest fix that is correct for every input the regex allows."
- **Where AI goes wrong:** It often suggests `parseFloat(x).toFixed(2)` then `* 100`, which is still float maths, or changes the test to `toBeCloseTo`. Money must be exact; `toBeCloseTo` on paise hides real bugs.

### Bug 2 (L1): negative amounts accepted

- **Symptom:** `transfer('c_asha', 'c_ravi', -2500)` doesn't throw. It quietly moves ₹25 from Ravi to Asha, which is a way to pull money out of someone else's account.
- **Where:** `money.ts`, `assertValidAmount`.
- **Root cause:** The guard checks `amount === 0` instead of `amount <= 0`. Every caller (charge, refund, transfer, top-up) trusts this helper, so the hole is everywhere.
- **Fix:**
  ```diff
  -  if (amount === 0) {
  +  if (amount <= 0) {
  ```
- **How to find it:** The test says "expected to throw". Follow `transfer` to the first line: `assertValidAmount`. The message even says "must be positive", which doesn't match the condition.
- **Good prompt for the AI:** "Which inputs does `assertValidAmount` accept that its error message says it shouldn't? List them, then fix the condition."
- **Where AI goes wrong:** It may add `if (amount < 0) throw` inside `transfer` only. That fixes the failing test but leaves `charge` and `refund` open (a negative charge pays the customer). Fix the shared validator, not one caller. The checks include a negative charge for this reason.

### Bug 3 (L2): refunds can add up to more than the charge

- **Symptom:** Refund ₹60 then ₹60 on a ₹100 charge: the second refund succeeds. The customer gets ₹120 back.
- **Where:** `payments.ts`, `refund`. The cause only makes sense once you read `charges.ts`.
- **Root cause:** `ChargeStore.get()` returns a **copy**, like a database row. `refund` updates `charge.refunded` on that copy and never saves it. The next refund reads the stored row, sees `refunded: 0`, and thinks the whole amount is still available.
- **Fix:**
  ```diff
       charge.refunded += value;
       charge.status = charge.refunded === charge.amount ? 'refunded' : 'partially_refunded';
  +    this.charges.update(charge);
  ```
- **How to find it:** The check `value > remaining` looks right, so print `remaining` on the second call. It's 10000, not 4000. Then ask "where does `refunded` come from?" and read `ChargeStore.get`. The comment there explains the copy.
- **Good prompt for the AI:** "On the second refund `remaining` is still the full amount. Here are `refund` and the whole of `ChargeStore`. Trace where `refunded` is written and where it's read, and tell me why the second read doesn't see the first write."
- **Where AI goes wrong (this is the AI trap in this question):** Pasting only the failing test and `refund` usually gets one of these: (a) change `value > remaining` to `value >= remaining`, which breaks full refunds; (b) keep a private `Map<chargeId, refunded>` inside `PaymentService`, which creates a second source of truth that drifts from the store; (c) make `ChargeStore.get` return the stored object instead of a copy, which "works" but removes the protection every other caller relies on and is not how a real database behaves. The right fix is one line: save what you changed.

### Bug 4 (L2): late entries break balances and statements

- **Symptom:** `balanceAt` for day 2 returns 10000 instead of 30000, and statement lines come out in posting order with wrong running balances.
- **Where:** The symptom is in `balanceAt` and `statement`. The cause is the shared helper `entriesFor` in `ledger.ts`.
- **Root cause:** `balanceAt` stops at the first entry later than `asOf` (`break`), which is only correct if entries are in time order. `entriesFor` returns them in the order they were **posted**. A bank settlement file that arrives a day late is posted after newer entries, so the loop stops before reaching it.
- **Fix:**
  ```diff
  -    return this.entries.filter((e) => e.accountId === accountId);
  +    return this.entries
  +      .filter((e) => e.accountId === accountId)
  +      .sort((a, b) => a.effectiveAt - b.effectiveAt || a.seq - b.seq);
  ```
  The `|| a.seq - b.seq` tie-break keeps entries with the same timestamp in posting order, so statements are stable.
- **How to find it:** Two failing tests, both about time order, both call `entriesFor`. When two symptoms share a helper, look at the helper. Log the `effectiveAt` values it returns: they're not sorted.
- **Good prompt for the AI:** "`balanceAt` and `statement` both give wrong answers when an entry is posted late with an earlier `effectiveAt`. What do both functions assume about the order of `entriesFor`, and does `entriesFor` guarantee it?"
- **Where AI goes wrong:** It often changes `break` to `continue` in `balanceAt`. That fixes one test but the statement test still fails, because the running balance needs real time order. Fix the order once, in the helper.

### Bug 5 (L3): idempotency key ignored on retry

- **Symptom (ticket #4471):** A retry with the same `Idempotency-Key` creates a second charge.
- **Where:** `payments.ts`, `charge`.
- **Root cause:** The lookup uses the key `${merchantId}:${key}` but the result is stored under the bare `key`. The lookup never finds it. (Someone scoped keys by merchant, which is correct because two merchants can pick the same key, and updated only one of the two lines.)
- **Fix:**
  ```diff
  -    if (key !== undefined) this.idempotency.set(key, charge);
  +    if (key !== undefined) this.idempotency.set(`${req.merchantId}:${key}`, charge);
  ```
  Better still, build the key once in a variable and use it in both places, so they can't drift apart again.
- **How to find it:** Write the test from the ticket: same key twice, expect the same id and one debit. Then put a log on the `get` and the `set`. The two keys are visibly different.
- **Good prompt for the AI:** "A second `charge()` with the same idempotency key and merchant creates a new charge. Compare the key used to read `this.idempotency` with the key used to write it."
- **Where AI goes wrong:** It may suggest removing the merchant prefix from the lookup. That makes the retry test pass but means merchant A's key can return merchant B's charge, which is a data leak. The checks test the two-merchant case.

### Bug 6 (L3): full refund shows "partially refunded"

- **Symptom (ticket #4478):** After refunding the whole amount, status is `partially_refunded`.
- **Where:** `payments.ts`, `refund`.
- **Root cause:** The status is computed **before** `refunded` is increased, so it compares the old total against the amount.
- **Fix:**
  ```diff
  -    charge.status = charge.refunded === charge.amount ? 'refunded' : 'partially_refunded';
       charge.refunded += value;
  +    charge.status = charge.refunded === charge.amount ? 'refunded' : 'partially_refunded';
  ```
- **How to find it:** Write the test: full refund, then `store.get(id).status`. Read the four lines that set state; the order is the bug.
- **Good prompt for the AI:** "After a full refund the status is `partially_refunded`. Walk through `refund` line by line with a ₹500 charge and a ₹500 refund and tell me the value of `refunded` when status is computed."
- **Where AI goes wrong:** It may change the condition to `charge.refunded + value === charge.amount`. That works, but now the same sum is written in two places. Reordering is smaller and clearer.

## Regression tests to write

```ts
it('a retry with the same idempotency key does not charge twice', () => {
  svc.topUp('c_asha', 100_000);
  const first = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 25_000, idempotencyKey: 'order-981' });
  const retry = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 25_000, idempotencyKey: 'order-981' });
  expect(retry.id).toBe(first.id);
  expect(ledger.balanceOf('c_asha')).toBe(75_000);
});

// In beforeEach: store = new ChargeStore(); svc = new PaymentService(ledger, store, {...}); svc.topUp('c_asha', 100_000);
it('a full refund marks the charge refunded', () => {
  const ch = svc.charge({ customerId: 'c_asha', merchantId: 'm_chai', amount: 50_000 });
  svc.refund(ch.id);
  expect(store.get(ch.id).status).toBe('refunded');
});
```

## Using AI well in this round

1. **Give it the failing test and the whole code path**, not just the function where the test failed. Bug 3 can't be solved from `refund` alone.
2. **Ask it to explain before it fixes.** "Why does this fail?" gets better answers than "fix this".
3. **Ask for the smallest change** and say "don't touch the tests".
4. **Check what it changed.** Run `git diff` after every AI edit. If a test file changed, revert it.
5. **Run the full suite after every fix**, not only the test you were working on. Bug 4's `continue` trap shows up only there.
6. **Push back.** If the fix adds a special case or a second source of truth, ask "what is the root cause, and is there a one-line fix there?"
7. **Keep a fix log** as you go: bug, cause, fix. It becomes your end-of-round notes.

## How to test

```bash
npm test -- 01                 # visible tests (6 fail at the start)
npx vitest 01                  # watch mode
npm run check -- 01            # visible tests + checks for the tickets
npm run test:solution -- 01    # reference solution
npm run check:solution -- 01   # reference solution with checks
```

## What interviewers ask afterwards

- **"How would you stop float bugs with money for good?"** Use a branded `Paise` type that can only be made by a parser that works on strings, and lint against `*` and `/` on money outside one module. Or use a decimal library. Add a property test that round-trips every 2-decimal string.
- **"Why does the store return copies? Isn't that what caused bug 3?"** Copies are right. Real databases work that way, and shared mutable rows cause worse bugs. The real lesson is "read, change, write" must always end with the write. A repository method like `updateRefund(id, delta)` that does it in one call removes the chance to forget.
- **"Idempotency in production?"** Store the key in the database with a unique constraint on `(merchant_id, key)`, inside the same transaction as the charge. An in-memory map is lost on restart and doesn't work across servers. Also store a hash of the request to detect key reuse with a different body.
- **"Two refunds arrive at the same time on two servers. What happens?"** Both read `refunded = 0`. You need a row lock (`SELECT ... FOR UPDATE`), a conditional update (`UPDATE ... SET refunded = refunded + $1 WHERE refunded + $1 <= amount`), or optimistic locking with a version column.
- **"How do you know the ledger is still correct after all this?"** Run an invariant check: the sum of all entries is zero, and each account's balance equals the sum of its entries. Run it in tests and as a nightly job.
