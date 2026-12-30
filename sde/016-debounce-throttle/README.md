# 016 · Debounce and throttle

**Topic:** timers, rate control, closures · **Asked at:** Flipkart, Swiggy, Microsoft, Atlassian, Uber (frontend and backend loops)

Write `debounce` (wait until calls stop, then run once) and `throttle` (run at most once per time window). Both wrap a function and return a new one. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 016                  # your code
npm run test:solution -- 016     # the reference solution
```

Use `setTimeout`, `clearTimeout` and `Date.now()`. The tests use Vitest fake timers, which control all three.

---

## L1 · Trailing debounce

```ts
const save = debounce((text: string) => api.saveDraft(text), 500);
save('h'); save('he'); save('hel');   // only one save, 500 ms after the last keystroke, with 'hel'
```

- `debounce(fn, waitMs)` returns a function that takes the same arguments as `fn`.
- Each call **restarts** the wait. When `waitMs` passes with no new call, call `fn` once with the **latest** arguments.
- If the returned function is never called, `fn` is never called.
- `waitMs` must be a finite number `>= 0`, or throw a `RangeError`.

## L2 · Leading and trailing edges, `cancel`, `flush`

- Options `{ leading?: boolean = false, trailing?: boolean = true }`.
  - **Leading:** the first call of a burst runs `fn` straight away.
  - **Trailing:** when the burst ends, run `fn` with the latest arguments, **but only if there was a call that hasn't run yet**. So with both edges on, a single call runs `fn` once, not twice.
  - A burst ends when `waitMs` passes with no calls. The next call starts a new burst (and fires the leading edge again).
- The returned function also has:
  - `cancel()`: drop any pending call and end the burst.
  - `flush()`: if a call is pending, run it **now**. Returns the latest result of `fn`.
  - `pending()`: `true` while a burst is in progress (a timer is waiting).

## L3 · `maxWait`, `throttle` and return values

- **`maxWait` (debounce):** during a burst that never goes quiet, force a call at most `maxWait` ms after the burst started or after the last forced call. Use the latest arguments. `maxWait < waitMs` throws a `RangeError`. Example: wait 100, maxWait 200, calls every 50 ms from 0 to 450 → `fn` runs at 200, 400, and 550 (trailing).
- **`throttle(fn, waitMs, { leading = true, trailing = true })`:**
  - The first call opens a window of `waitMs`. With `leading`, `fn` runs at once.
  - Calls inside the window are remembered (latest arguments win).
  - When the window ends, with `trailing`, if a call is waiting, run it and open a **new** window. So `fn` never runs twice within `waitMs`.
  - `leading: false` and `trailing: false` together throw a `RangeError`.
  - `throttle` also has `cancel`, `flush` and `pending`.
- **Return value:** every call of the wrapped function returns the result of the **most recent real call** of `fn` (`undefined` if there hasn't been one).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
