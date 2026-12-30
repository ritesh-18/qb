# 070 · Expense Sharing (Splitwise)

**Topic:** low-level design, money handling, greedy algorithms · **Asked at:** LLD rounds at Flipkart, Razorpay, PhonePe, CRED, Atlassian, Microsoft

Build the ledger behind an expense-sharing app: record who paid for what, split it equally, exactly or by percentage without losing a single paisa, and finally suggest the fewest practical payments to settle up, per group. All amounts are **integer paise** (₹1 = 100 paise). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 070                # your code
npm run test:solution -- 070   # the reference solution
```

---

## L1 · Equal splits and balances

```ts
const l = new ExpenseLedger();
l.addExpense({ paidBy: 'asha', amount: 10_000, split: { type: 'equal', participants: ['asha', 'ravi', 'meera'] } });
// 'E1'
l.shares('E1');   // { asha: 3334, ravi: 3333, meera: 3333 }
l.balances();     // { asha: 6666, ravi: -3333, meera: -3333 }
```

- `addExpense({ paidBy, amount, split })` returns an id: `E1`, `E2`, ... `amount` must be a positive integer, or throw a `RangeError`.
- Equal split: each participant's share is `floor(amount / n)`. The leftover paise (`amount - share × n`) go **one each to the first participants** in the list order. An empty list throws a `RangeError`. A name listed twice throws an `Error` containing `duplicate`.
- The payer may or may not be a participant.
- `shares(expenseId)` returns `{ user: paise }`. An unknown id throws `unknown expense`.
- `balances()` returns each user's net position: positive means others owe them, negative means they owe. Users with a zero balance are **left out**. All balances always add up to exactly 0.

## L2 · Exact and percentage splits, rounding, settling

- Exact split: `{ type: 'exact', shares: { ravi: 1000, meera: 500 } }`. Every share must be a non-negative integer (`RangeError` otherwise), and they must add up to `amount`, or throw an `Error` containing `sum`.
- Percentage split: `{ type: 'percent', percents: { a: 50, b: 30, c: 20 } }`. Percentages must be `>= 0` (`RangeError`) and add up to 100 (within `1e-9`), or throw an `Error` containing `100`.
  - Rounding uses the **largest remainder method**: compute `amount × p / 100` for each person, floor it, then hand out the leftover paise one at a time to the people with the **largest fractional parts** (ties: whoever comes first in the object). The shares always add up to exactly `amount`.
- `toPaise(rupees)` converts a rupee amount to integer paise with `Math.round`, so `toPaise(0.1 + 0.2) === 30`.
- `settle(from, to, amount)` records that `from` paid `to` back: `from`'s balance goes up by `amount`, `to`'s goes down. `from === to` throws an `Error` containing `yourself`. A non-positive or non-integer amount throws a `RangeError`.

## L3 · Simplify debts, and group ledgers

- `simplify()` returns a list of `{ from, to, amount }` payments that brings every balance to zero. Use this greedy rule so the answer is deterministic: repeatedly take the **biggest debtor** and the **biggest creditor** (ties broken by name, alphabetically), and transfer the smaller of the two amounts. It uses at most (number of people with a non-zero balance − 1) payments.
- Expenses and settlements take an optional `group` (for example `'goa-trip'`). `balances(group)` and `simplify(group)` only consider entries in that group. Without a group argument, they consider **everything**.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
