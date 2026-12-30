# 104 · Lock Manager with Deadlock Detection

**Topic:** concurrency, databases, graphs (cycle detection) · **Asked at:** Oracle, Microsoft, Amazon, Google, and database or infrastructure teams (PostgreSQL, MySQL and CockroachDB all have one of these inside)

Build the lock manager a database uses: transactions ask for locks on resources, wait in a queue when the lock is taken, and when two of them wait on each other forever, the manager notices and aborts one. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 104                  # your code
npm run test:solution -- 104     # the reference solution
```

---

## L1 · Exclusive locks with an async wait queue

```ts
const lm = new LockManager();
await lm.acquire('T1', 'row:1');      // granted
const p = lm.acquire('T2', 'row:1');  // waits
lm.release('T1', 'row:1');            // T2 gets it, and p resolves
```

- `acquire(tx, resource): Promise<void>` resolves when `tx` holds the lock.
  - If nobody holds it and nobody is queued, grant it immediately.
  - If `tx` already holds it, resolve immediately (re-entrant; it's still held once).
  - Otherwise `tx` joins the end of the resource's **FIFO queue**.
  - A transaction can wait for **only one** lock at a time (like a thread that is blocked). If `tx` is already waiting, `acquire` rejects with `LockError`.
- `release(tx, resource)` releases the lock and grants it to the next transaction in the queue. Throws `LockError` if `tx` doesn't hold it.
- `releaseAll(tx)` aborts the transaction: its pending `acquire` (if any) rejects with `LockError` and leaves the queue, and every lock it holds is released.
- `holders(resource)` returns the ids holding the lock, sorted. `queue(resource)` returns the ids waiting, in queue order. Both return `[]` for unknown resources.

## L2 · Wait-for graph and deadlock detection

- `waitForGraph(): Record<string, string[]>`. One entry per **waiting** transaction, listing (sorted) the transactions it waits for:
  - every **holder** of the resource whose lock conflicts with its request, and
  - every transaction **ahead of it in the queue** whose request conflicts with its request (because the queue is FIFO, it can't go before them).
  - In L1 and L2 every lock is exclusive, so everything conflicts.
- Each transaction's **age** is the order in which the manager first saw its id in `acquire`. The first one seen is the oldest.
- Every time a request has to wait, check for a cycle in the wait-for graph. A new wait only adds edges out of the requester, so look for a cycle that goes through the requester.
- If there is a cycle, pick the **youngest** transaction in it as the victim. Abort the victim: its pending `acquire` rejects with `DeadlockError` (with `victim` set), and all its locks are released, so the others can continue. The victim is not necessarily the transaction that just made the request.
- Keep checking until the requester is either granted or no longer in a cycle.

## L3 · Shared and exclusive locks, upgrades, timeouts, cycle path

- `acquire(tx, resource, mode = 'X', { timeoutMs? })`, where `mode` is `'S'` (shared) or `'X'` (exclusive). `S` is compatible with `S`. Every other pair conflicts.
- **Grant rule:** grant at once if the request is compatible with all current holders **and** the queue is empty. A new reader must not jump ahead of a waiting writer (that would starve writers).
- **Re-entrant:** holding `X` and asking for `S` or `X`, or holding `S` and asking for `S`, resolves immediately.
- **Upgrade:** holding `S` and asking for `X`. If `tx` is the only holder, upgrade at once. Otherwise the request goes to the **front** of the queue and waits for the other holders to leave. When granted, `tx` holds `X`.
- When a lock is released, grant from the front of the queue for as long as each request is compatible (several readers in a row can all be granted).
- `DeadlockError.cycle` reports the cycle: the transaction ids in wait-for order, starting with the requester, each listed once. For example `['T3', 'T1', 'T2']` means T3 waits for T1, T1 waits for T2, and T2 waits for T3. The error message contains the path, like `T3 -> T1 -> T2 -> T3`. When there are several choices, follow the wait-for edges in sorted order.
- **Timeouts:** if `timeoutMs` passes before the lock is granted, the `acquire` rejects with `LockTimeoutError` (with `tx` and `resource`) and leaves the queue. Requests behind it may now be grantable, so grant them. The locks `tx` already holds are kept. A granted request cancels its timer.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
