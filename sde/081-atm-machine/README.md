# 081 · ATM (LLD)

**Topic:** LLD, sessions and state, constrained change-making, security rules · **Asked at:** Amazon, Microsoft, Goldman Sachs, JPMorgan, PhonePe, Paytm, Walmart

Design the software inside an ATM: a card session with a PIN, balance and withdrawals, dispensing real notes from a limited cash box, and the rules a bank insists on (daily limits, locking a card after wrong PINs, an audit log). Amounts are whole **rupees**. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 081                  # your code
npm run test:solution -- 081     # the reference solution
```

---

## L1 · PIN, balance, withdraw

```ts
const bank = new Bank();
bank.addAccount({ cardNumber: '4111', pin: '1234', balance: 50_000 });
const atm = new ATM(bank);
atm.insertCard('4111');
atm.enterPin('1234');        // true
atm.balance();               // 50000
atm.withdraw(2_500);         // { 2000: 1, 500: 1 }  (notes dispensed)
bank.balanceOf('4111');      // 47500
```

- `Bank`: `addAccount({ cardNumber, pin, balance, dailyLimit? })` (duplicate card → `Error`), `balanceOf(cardNumber)`.
- `new ATM(bank, options?)`. The ATM holds one card at a time.
- `insertCard(cardNumber)`: unknown card → `Error` containing `unknown card`. A card already inserted → `Error` containing `already`.
- `enterPin(pin): boolean`: `true` and the session is authenticated, or `false` for a wrong PIN. With no card inserted, throw `AuthError`.
- `balance()` and `withdraw(amount)` need an authenticated session, else `AuthError` (exported).
- `withdraw(amount)` returns the notes dispensed, as `{ denomination: count }`, and lowers the balance.
  - `amount` must be a positive integer multiple of 100, else `RangeError`.
  - More than the balance → `InsufficientFundsError`.
  - A failed withdrawal changes nothing.
- `ejectCard()` ends the session.

## L2 · Dispensing notes

- Option `cash: { [denomination]: count }`. Default: `{ 2000: 100, 500: 100, 200: 100, 100: 100 }`.
- `withdraw` must dispense the amount **exactly**, using notes the ATM actually has, with the **fewest notes possible**. Note that the greedy approach (largest note first) can fail even when an answer exists: for 600 with one 500 and three 200s, greedy takes the 500 and gets stuck, but three 200s work.
- If the amount can't be made, throw `CashUnavailableError`. Nothing changes.
- Export `planNotes(amount, available): Notes | null`, the function that does this (returns `null` if impossible).
- `cashLeft()` returns the remaining notes (a copy), and `totalCash()` their total value.

## L3 · Daily limit, card lock, transaction log

- Option `now?: () => number` (default `Date.now`).
- **Daily limit:** each account has `dailyLimit` (default 20,000). Successful withdrawals on the same **UTC day** (`Math.floor(now() / 86_400_000)`) can't add up to more than that. Going over → `DailyLimitError`. Failed withdrawals don't count.
- Checks happen in this order: amount format (`RangeError`), session (`AuthError`), daily limit, balance, cash.
- **Card lock:** 3 wrong PINs **in a row** lock the card. The count is kept per card across sessions, and a correct PIN resets it. On the third wrong PIN, `enterPin` ejects the card and throws `CardLockedError`. Inserting a locked card throws `CardLockedError`.
- **Transaction log:** `transactions(cardNumber)` returns the card's history, oldest first. Each entry has `type` and `at` (`now()`):
  - `{ type: 'balance' }` for a balance check.
  - `{ type: 'withdrawal', amount }` for a successful withdrawal.
  - `{ type: 'withdrawal_failed', amount, reason }` where `reason` is `'daily_limit'`, `'insufficient_funds'` or `'cash_unavailable'`. (Bad amounts and missing sessions aren't logged.)
  - `{ type: 'pin_failed' }` for each wrong PIN, and `{ type: 'card_locked' }` when the card gets locked.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
