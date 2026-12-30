# 081 · ATM (LLD): Solution and analysis

## Why interviewers ask this

- **It's one of the most common LLD prompts**, along with parking lots and elevators. Everyone has used an ATM, so no time is wasted explaining the domain, and the interviewer can focus on your design: what are the classes, who owns which state, and where does each rule live.
- **The cash problem has a trap.** Most candidates dispense greedily (largest note first). That's correct only when the ATM has unlimited notes of every kind. With a real, limited cash box it can fail even when a valid answer exists. Spotting this is a strong signal.
- **Banks care about rules and audit.** Daily limits, locking a card after wrong PINs, and logging every action are standard requirements. They test whether you validate before changing state and whether you keep security state in the right place (the bank, not the ATM).

**At SDE-2 level, they expect you to:** produce a clean class design with a clear session model, write a correct dispensing algorithm and explain why greedy isn't enough, and order the validations so that a failed withdrawal never leaves money or notes in a half-updated state.

## The key idea

### Who owns what

```
 Bank                         ATM
 ├─ accounts                  ├─ cash box (notes)
 │   ├─ balance               ├─ current card (session)
 │   ├─ pin                   └─ authenticated?
 │   ├─ failed PIN count
 │   ├─ locked
 │   ├─ withdrawn per day
 │   └─ transaction log
```

The wrong-PIN count, the lock and the daily total belong to the **account at the bank**, not to the ATM. Otherwise a thief could try two PINs at each of many ATMs, or withdraw the daily limit at every machine in town. The ATM owns only its cash and the current session.

### Dispensing: search, not greedy

Greedy works for "unlimited coins in a canonical system" (like Indian notes with no shortage). With limited notes it can paint itself into a corner:

```
 600 from { 500: 1, 200: 3 }
 greedy: 500 → 100 left → no 100s → fail
 search: 0 × 500 → 3 × 200 = 600  ✓
```

The solution does a depth-first search from the largest note, trying the **most** notes of each kind first (so good answers are found early), and prunes any branch that can't beat the best answer so far:

```
 if (used + Math.ceil(left / d) >= bestCount) return;   // even all-d notes can't do better
```

With 4 denominations, the search space is small. A dynamic-programming solution over `amount / 100` is the other good answer: `dp[x]` = fewest notes to make `x`, processing each denomination with its count limit.

### Validate everything, then change everything

`withdraw` runs every check (format, session, daily limit, balance, cash plan) before it touches anything. Only after `planNotes` returns a plan does it subtract from the balance, update the daily total and remove notes. If any check fails, nothing has changed, and the failure is logged with its reason.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Session, PIN, balance, withdraw | `Bank` owns accounts; `ATM` owns a session (`card`, `authenticated`). One `session()` guard. |
| L2 | Note dispensing | `planNotes` as a pure function: easy to test alone, and it doesn't touch the cash box until the plan is accepted. Fewest notes via pruned search. |
| L3 | Daily limit, lock, log | Per-account state at the bank. Daily totals keyed by UTC day number. A log entry for every action, with failure reasons. |

### Why the PIN counter is "in a row" and per card

Resetting on a correct PIN avoids locking out a real customer who mistypes once a month. Counting per card at the bank (across sessions and ATMs) stops someone from ejecting and reinserting the card to reset the count. The tests do exactly that.

### Why the daily limit is keyed by day number

`Math.floor(now / 86_400_000)` gives the UTC day. Keeping a map from day to amount means the limit "resets" by itself at midnight, with no scheduled job. In a real bank, the day boundary follows the bank's own time zone and business rules; UTC keeps this exercise simple and deterministic.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
withdraw(amount: number): Notes {
  if (!Number.isInteger(amount) || amount <= 0 || amount % 100 !== 0) throw new RangeError(...);
  const acc = this.session();
  const today = Math.floor(this.now() / DAY_MS);
  const already = acc.withdrawn.get(today) ?? 0;
  if (already + amount > acc.dailyLimit) { this.log(acc, { type: 'withdrawal_failed', amount, reason: 'daily_limit' }); throw new DailyLimitError(...); }
  if (amount > acc.balance)               { this.log(...insufficient_funds...); throw new InsufficientFundsError(...); }
  const plan = planNotes(amount, this.cash);
  if (!plan)                              { this.log(...cash_unavailable...); throw new CashUnavailableError(...); }
  // all checks passed: now change state
  acc.balance -= amount;
  acc.withdrawn.set(today, already + amount);
  for (const [d, n] of Object.entries(plan)) this.cash[Number(d)]! -= n;
  this.log(acc, { type: 'withdrawal', amount });
  return plan;
}
```

```ts
const search = (i: number, left: number, used: number): void => {
  if (left === 0) { if (used < bestCount) { bestCount = used; best = [...counts]; } return; }
  if (i === denoms.length || used >= bestCount) return;
  const d = denoms[i]!;
  if (used + Math.ceil(left / d) >= bestCount) return;          // prune
  for (let k = Math.min(available[d]!, Math.floor(left / d)); k >= 0; k--) {
    counts[i] = k;
    search(i + 1, left - k * d, used + k);
  }
  counts[i] = 0;
};
```

```ts
enterPin(pin: string): boolean {
  ...
  acc.failedPins++;
  this.log(acc, { type: 'pin_failed' });
  if (acc.failedPins >= MAX_PIN_ATTEMPTS) {
    acc.locked = true;
    this.log(acc, { type: 'card_locked' });
    this.ejectCard();
    throw new CardLockedError('too many wrong PINs: card locked');
  }
  return false;
}
```

## Complexity

Let D be the number of denominations and C the largest note count usable for one withdrawal.

| Operation | Time | Notes |
| --- | --- | --- |
| `insertCard`, `enterPin`, `balance`, `ejectCard` | O(1) | |
| `planNotes` | O(C^(D−1)) worst case, much less with pruning | D = 4 here. DP alternative: O((amount / 100) × D × C). |
| `withdraw` | `planNotes` + O(D) | |
| `transactions` | O(n) | n = entries in that card's log (it copies them). |
| Space | O(accounts + log entries + days with withdrawals) | |

## Common mistakes

1. **Greedy note selection** with a limited cash box. It fails on cases like 600 from {500: 1, 200: 3}.
2. **Changing the balance before checking the cash**, then failing to dispense and leaving the customer charged for money they never got.
3. **Keeping the wrong-PIN counter on the ATM or in the session**, so ejecting the card resets it.
4. **Never resetting the counter on a correct PIN**, which locks out honest customers over time.
5. **Counting failed withdrawals towards the daily limit.**
6. **Floating-point or non-multiple amounts** (`withdraw(150)` must fail before anything else).
7. **Leaving the session open after the card is locked.**
8. **Logging only successes**, which makes disputes ("the ATM didn't give me money") impossible to investigate.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| logs in, balance, withdraw | The L1 flow and the bank balance. |
| wrong PIN returns false | No session without the right PIN. |
| needs card and PIN; eject ends session | Session guards and one card at a time. |
| bad amounts and overdrafts | Validation, and exact-balance withdrawals (mistake 6). |
| fewest notes with plenty of cash | The usual case. |
| greedy fails | Mistake 1, tested on `planNotes` directly. |
| cannot make the amount | `CashUnavailableError` and nothing changes (mistake 2). |
| cash across customers | The cash box is shared ATM state. |
| daily limit resets at UTC midnight | Boundary at exactly the limit, and the reset. |
| per-account limit; failed withdrawals don't count | Mistake 5, and the check order. |
| lock after 3 wrong PINs across sessions | Mistakes 3 and 7. |
| correct PIN resets the counter | Mistake 4. |
| transaction log | Types, amounts, reasons, timestamps (mistake 8). |

## How to test

```bash
cd practice/sde
npm test -- 081
npx vitest 081                  # watch mode
npx vitest run 081 -t "L2"      # one level
npm run test:solution -- 081
```

## Follow-up questions to expect

- **"Model the ATM screens as a state machine."** States like `Idle → CardInserted → Authenticated → (SelectingTransaction / Dispensing) → Idle`, with each state accepting only certain actions. This is the State pattern: each state is a class that handles `insertCard`, `enterPin`, `withdraw` and moves to the next state, which removes `if (!this.card)` checks from every method.
- **"The cash dispenser jams after the bank has debited the account."** The ATM and the bank must agree. The usual flow: the bank places a hold, the ATM dispenses, the ATM confirms (the bank finalises the debit) or reports a failure (the bank reverses the hold). If the ATM crashes in between, reconciliation of the cash cassettes against the bank's records at the end of the day finds and reverses it.
- **"How does the ATM talk to the bank safely?"** Over an encrypted network connection, with the PIN encrypted inside a hardware security module (the ATM never sees or stores the PIN in plain text, and the bank stores only a protected form). Every request has a unique id so retries over a flaky network are idempotent.
- **"How would you support other transactions (deposit, transfer, mini statement)?"** A `Transaction` interface with `validate()` and `execute()` and one class per type (the Command pattern). The ATM's session code doesn't change when a new transaction type is added, and each command writes its own log entry.
- **"What if the ATM runs out of 500 notes?"** `planNotes` already uses only what's left. Beyond that, the ATM should report low cash levels per denomination to the bank so cash-loading teams can refill it before customers start seeing "cannot dispense".
