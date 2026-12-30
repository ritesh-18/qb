# 067 · Vending Machine (State Pattern)

**Topic:** low-level design, state machines, dynamic programming · **Asked at:** LLD rounds at Amazon, Flipkart, Paytm, Zoho, Walmart Global Tech

Build a vending machine that moves through clear states as a customer selects a product and pays. Then make change with a limited coin box (where greedy fails), and finally add refunds, stock, an admin restock and an audit log. Amounts are whole rupees. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 067                # your code
npm run test:solution -- 067   # the reference solution
```

---

## L1 · Select, insert, dispense

```ts
const m = new VendingMachine({ products: [{ code: 'A1', name: 'Parle-G', price: 10, stock: 2 }] });
m.select('A1');   // state: 'collecting'
m.insert(5);      // balance 5
m.insert(10);     // state: 'ready'
m.dispense();     // { code: 'A1', name: 'Parle-G', change: [5] }, state back to 'idle'
```

- States: `'idle'` → `select(code)` → `'collecting'` → `insert(coin)` until `balance >= price` → `'ready'` → `dispense()` → `'idle'`.
- `select` works only in `'idle'`. `insert` works in `'collecting'` and `'ready'` (overpaying is allowed). `dispense` works only in `'ready'`. Anything else throws `InvalidStateError`.
- An unknown product code throws an `Error` containing `unknown product`. A coin that isn't one of the `denominations` (default `[1, 2, 5, 10]`) throws a `RangeError` and isn't added.
- `dispense()` decrements the stock and returns `{ code, name, change }`, where `change` is a list of coins, **largest first**, using the **fewest coins** possible. Without a `coins` option, the machine has unlimited coins of every denomination.
- `balance` is the sum of coins inserted for the current purchase. `stock(code)` returns the current stock.

## L2 · Change from a limited coin box

- Export `makeChange(amount, denominations, counts?)`. It returns the fewest coins (largest first) that add up to `amount`, using at most `counts[d]` coins of denomination `d` (a missing entry means 0), or unlimited coins if `counts` is omitted. Return `null` if it's impossible. `makeChange(0, ...)` is `[]`.
- Greedy (always take the biggest coin) is **wrong** here: with `{ 5: 1, 2: 3 }`, change of 6 is `[2, 2, 2]`, but greedy takes the 5 and gets stuck.
- The `coins` option gives the machine a limited coin box. Inserted coins go **into** the box straight away. Change comes **out** of it.
- If change can't be made, `dispense` throws `ChangeError` and **nothing changes**: the state stays `'ready'`, nothing is dispensed, and stock and coins are untouched.
- `coinInventory()` returns the box as `{ [denomination]: count }` with an entry for every denomination, or `null` for an unlimited machine.

## L3 · Refunds, stock, admin and audit

- `cancel()` (in `'collecting'` or `'ready'`) returns the exact coins inserted, in insertion order, takes them back out of the box, and goes to `'idle'`. In `'idle'` it throws `InvalidStateError`.
- Selecting a product with stock 0 throws `OutOfStockError`.
- `restock(code, quantity, pin)` adds stock. The pin is the `adminPin` option (default `'0000'`). Check in this order: a wrong pin throws an `Error` containing `unauthorized`; not `'idle'` throws `InvalidStateError`; an unknown code throws `unknown product`; a quantity that isn't an integer `>= 1` throws a `RangeError`.
- `audit()` returns every action as `{ seq, action, detail }`, with `seq` starting at 1. Successful actions log `'select'`, `'insert'`, `'dispense'`, `'cancel'` or `'restock'`. **Every failed action** (any error thrown by the machine's methods except `stock()`) logs one `'error'` entry, with the error message as `detail`. The `detail` of a `'select'` entry contains the product code.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
