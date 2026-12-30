# 070 · Expense Sharing (Splitwise): Solution and analysis

## Why interviewers ask this

- **It's the most popular "design an app" LLD question in Indian interviews.** Everyone has split a Goa trip or a flat's electricity bill, so requirements are easy to agree on, and the interviewer can focus on your modelling.
- **It's really a test of handling money correctly.** Floating-point rupees (`0.1 + 0.2 = 0.30000000000000004`), shares that don't add up to the bill, and a paisa that disappears in rounding are all bugs that real fintech teams (Razorpay, PhonePe, CRED) care about.
- **"Simplify debts" brings in an algorithm.** The interviewer wants to see that you can reduce many IOUs to a few payments, and ideally that you know the true minimum is NP-hard, so a greedy approach is the practical answer.

**At SDE-2 level, they expect you to:** store money as integers, guarantee that shares add up to the amount, model the ledger so balances are easy to compute, and implement the greedy settlement with a clear explanation of its guarantee (at most n − 1 payments).

## The key idea

**Only net balances matter.** Every expense is a set of changes that sum to zero:

```
asha pays ₹100 for asha, ravi, meera (10000 paise):
  asha  +10000 (paid)  −3334 (her share)  = +6666
  ravi                 −3333              = −3333
  meera                −3333              = −3333
                                            ─────
                                              0
```

Store each expense as these deltas. A balance is the sum of a user's deltas. Who owed whom on which expense doesn't matter for settling up.

**Rounding without losing paise.** For percentages, floor everyone, then give the leftover paise to the people who lost the most to rounding:

```
₹9.99 split 50 / 30 / 20:
  raw      499.5   299.7   199.8
  floor    499     299     199     → 997, 2 paise left
  give +1 to the 2 biggest fractions (0.8, 0.7)
  result   499     300     200     → 999 ✓
```

**Simplifying.** Debtors only need to pay creditors. Greedy matching:

```
balances: A +500, B +300, C −600, D −200
 1. biggest debtor C (600), biggest creditor A (500) → C pays A 500
 2. biggest debtor now D (200), creditor B (300)     → D pays B 200
 3. C (100), B (100)                                → C pays B 100
```

Each step zeroes at least one person, so there are at most n − 1 payments.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Equal splits, balances | Integer paise everywhere. An expense becomes a map of deltas. Leftover paise go to the first participants, so shares always sum to the amount. |
| L2 | Exact and percentage splits, settle | A `Split` union type with one function that turns any split into shares. Largest remainder method for percentages. A settlement is just another entry with deltas. |
| L3 | Simplify, groups | Greedy biggest-debtor/biggest-creditor matching with deterministic ties. Groups are a label on each entry, and queries filter by it. |

### Why a discriminated union for splits?

`{ type: 'equal' } | { type: 'exact' } | { type: 'percent' }` lets TypeScript check that every case is handled, and adding a new split type (by shares like "2:1:1", or by adjustment) is one new case in one function. The alternative, a class per split type (strategy pattern), is also fine and worth mentioning. Pick one and explain why.

### Why not store "who owes whom" pairs?

Pairwise debts (`ravi owes asha 3333`) grow as O(n²) and need merging logic. Net balances are O(n), always consistent, and are what simplification needs anyway. Keep the raw expense entries as the source of truth (like an accounting ledger), and compute everything else from them.

### Is greedy optimal?

Not always. The true minimum number of payments relates to splitting people into the largest number of groups whose balances sum to zero, which is NP-hard in general. Greedy guarantees at most n − 1 payments and is what Splitwise-style apps do in practice. Say this; it shows you know where the limits are.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
case 'equal': {
  const base = Math.floor(amount / people.length);
  const extra = amount - base * people.length;
  return Object.fromEntries(people.map((p, i) => [p, base + (i < extra ? 1 : 0)]));
}

case 'percent': {
  const rows = entries.map(([user, p], index) => {
    const raw = (amount * p) / 100;
    const base = Math.floor(raw + 1e-9);          // guard against 699.9999999 style noise
    return { user, index, base, frac: raw - base };
  });
  let leftover = amount - rows.reduce((s, r) => s + r.base, 0);
  for (const r of [...rows].sort((a, b) => b.frac - a.frac || a.index - b.index)) {
    if (leftover === 0) break;
    r.base++; leftover--;
  }
}

simplify(group?: string): Transfer[] {
  // debtors / creditors from balances, then:
  for (;;) {
    const d = biggest(debtors), c = biggest(creditors);
    if (!d || !c) break;
    const amount = Math.min(d.left, c.left);
    transfers.push({ from: d.user, to: c.user, amount });
    d.left -= amount; c.left -= amount;
  }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `addExpense` | O(p log p) | p = participants (the sort is for percentages). |
| `balances` | O(total deltas) | Keep running totals per group for O(1) reads at scale. |
| `simplify` | O(n² log n) as written | n = people with non-zero balances. Two max-heaps make it O(n log n). |
| Space | O(total deltas) | |

## Common mistakes

1. **Floating-point rupees.** `33.33 + 33.33 + 33.33 = 99.99`, and a paisa is gone. Use integer paise.
2. **Rounding each share independently** so they sum to 9999 or 10001 instead of 10000.
3. **Giving all the leftover paise to the payer, or dropping them.** Small, but it's a correctness bug in a money app.
4. **Comparing percentage totals with `=== 100`.** `100 / 3 × 3` is `100` here, but other inputs give `99.99999999999999`. Use a tolerance.
5. **Storing pairwise debts and forgetting to net them**, so A owes B ₹50 and B owes A ₹30 shows up as two debts.
6. **Claiming greedy gives the true minimum.** It gives at most n − 1 payments, which is good enough.
7. **Non-deterministic simplification** (iterating a `Set` of equal balances in random order). Tests and users both prefer stable answers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| splits equally, leftover to the first participants | Mistakes 2 and 3. |
| payer doesn't have to be a participant | "I paid for your movie tickets". |
| balances add up, sum to zero, drop zeros | The zero-sum invariant and netting (mistake 5). |
| rejects bad amounts and lists | Non-integer paise are a bug, not an input. |
| exact splits must sum | Validation. |
| largest remainder method | The worked example above. |
| a third each | Repeating decimals still sum to the amount (mistake 4). |
| toPaise | Converting user input safely (mistake 1). |
| settling | A settlement is just another entry. |
| chain → one transfer | The point of simplifying. |
| biggest debtor with biggest creditor | Pins the exact greedy order (mistake 7). |
| settles everything with ≤ n − 1 transfers | The guarantee, on a messy input. |
| group ledgers | Filtering by group, and the all-groups view. |

## How to test

```bash
cd practice/sde
npm test -- 070
npx vitest 070                  # watch mode
npx vitest run 070 -t "L2"      # one level
npm run test:solution -- 070
```

## Follow-up questions to expect

- **"Multiple currencies on a trip abroad."** Store each expense in its original currency with the exchange rate used, and keep balances per currency. Convert only when settling, at a rate the group agrees on. Never mix currencies in one integer.
- **"Someone edits or deletes an old expense."** Don't mutate history. Add a reversing entry (the same deltas with opposite signs) and a new corrected entry. Balances stay correct, and you have an audit trail. That's how accounting ledgers and event sourcing (question 046) work.
- **"Store this in a database."** Tables: `expenses(id, group_id, paid_by, amount_paise, created_at)`, `expense_shares(expense_id, user_id, share_paise)`, `settlements(...)`. Keep a `balances(group_id, user_id, amount)` table updated in the same transaction as each expense, so reads are O(1). Use `BIGINT` for paise.
- **"Two people add expenses to the same group at once."** Each expense is an independent insert, so there's no conflict on the entries. If you keep a balances table, update it with `amount = amount + $delta` (an atomic increment), not read-modify-write.
- **"Can you find the true minimum number of payments?"** For small groups (say up to 15–20 people), yes: search over subsets of people whose balances sum to zero; the answer is n minus the maximum number of such disjoint subsets, found with bitmask DP. For larger groups, greedy is the practical choice.
