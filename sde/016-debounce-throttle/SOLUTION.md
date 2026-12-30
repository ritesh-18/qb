# 016 · Debounce and throttle: Solution and analysis

## Why interviewers ask this

- **It's the classic closure-and-timer question.** You need private state (the timer, the pending arguments) that lives across calls, which is exactly what closures give you.
- **It's everywhere.** Search-as-you-type, autosave, window resize handlers, scroll tracking, and on the backend: coalescing cache invalidations, batching metrics, limiting how often a config reload runs. lodash's `debounce` and `throttle` are two of the most used utility functions in JavaScript.
- **The edge options separate good answers from great ones.** Anyone can write a 6-line trailing debounce. Getting `leading + trailing` right (don't call twice for a single call) and explaining `maxWait` shows real understanding.

**At SDE-2 level, they expect you to:** write L1 from memory, explain debounce vs throttle with a concrete use case for each, add leading/trailing and cancel/flush without bugs, and test it with fake timers.

## The key idea

```
calls:      a  b  c              d                  (wait = 100)
time:       0  30 60             300
debounce:                  c@160                d@400      ← waits for quiet
throttle:   a@0     c@100        d@300                     ← at most once per 100
```

- **Debounce** answers "has the user stopped?". It waits for a quiet period.
- **Throttle** answers "how often may this run?". It guarantees a steady maximum rate even under constant calls.

Both keep a small amount of state in a closure:

```
timer         the pending setTimeout, or undefined when idle
pendingArgs   the latest arguments that haven't been used yet
lastResult    what fn returned last time
```

The "has a call happened that hasn't run yet?" question is answered by `pendingArgs !== undefined`. That's the trick that makes `leading + trailing` correct: the leading call consumes the arguments, so the trailing edge has nothing to run unless another call arrived.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Trailing debounce | Clear and restart the timer on every call. Keep the latest args. |
| L2 | `leading`, `trailing`, `cancel`, `flush`, `pending` | "Start of burst" = no timer is running. Leading runs at the start. Trailing only runs if `pendingArgs` is set. |
| L3 | `maxWait`, `throttle`, return values | `maxWait` caps the timer delay at the time left until the forced call. Throttle opens a new window after each trailing call. |

### How `maxWait` works

Without `maxWait`, a user who never stops typing never triggers a save. With it, the timer delay becomes:

```
delay = min( waitMs - (now - lastCallTime),  maxWait - (now - windowStart) )
```

When the timer fires, check which deadline it was. If the quiet period really passed, the burst is over (trailing call). If not, it was the `maxWait` deadline: run `fn`, set `windowStart = now`, and schedule again. lodash implements `throttle` as `debounce` with `maxWait = wait`, which is a neat fact to mention, but writing throttle directly (as here) is easier to explain.

### Why open a new window after a trailing throttle call?

If the trailing call at t=100 didn't open a window, a call at t=101 would run immediately as a "leading" call: two calls 1 ms apart, which breaks the promise of "at most once per 100 ms". The test "throttle keeps calls at least waitMs apart" checks this.

## Solution

See [`solution/index.ts`](./solution/index.ts). The heart of debounce:

```ts
const debounced = ((...args: A) => {
  const now = Date.now();
  const startOfBurst = timer === undefined;
  lastCallTime = now;
  pendingArgs = args;
  if (startOfBurst) {
    windowStart = now;
    if (leading) invoke();                 // consumes pendingArgs
  }
  if (timer !== undefined) clearTimeout(timer);
  timer = setTimeout(onTimer, delayFrom(now));
  return lastResult;
}) as Controlled<A, R>;

const onTimer = () => {
  const now = Date.now();
  if (now - lastCallTime >= waitMs) {      // quiet: the burst is over
    timer = undefined;
    if (trailing && pendingArgs) invoke();
    pendingArgs = undefined;
    return;
  }
  if (pendingArgs) invoke();               // the maxWait deadline
  windowStart = now;
  timer = setTimeout(onTimer, delayFrom(now));
};
```

And throttle:

```ts
const onWindowEnd = () => {
  timer = undefined;
  if (trailing && pendingArgs) {
    invoke(pendingArgs);
    timer = setTimeout(onWindowEnd, waitMs);   // a new window keeps calls spaced
  }
};
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| Each call of the wrapper | O(1) | O(1): one timer and one set of arguments |
| `cancel`, `flush`, `pending` | O(1) | |

## Common mistakes

1. **Calling `fn` twice for a single call** with `leading + trailing`. Track whether there are unused arguments.
2. **Using the first call's arguments** for the trailing call. Users expect the latest value (the full search text, not the first letter).
3. **Throttle that only uses timestamps** (`if (now - last >= wait) call()`). It drops the final call, so the UI never shows the last scroll position. That's why trailing exists.
4. **Throttle without a new window after the trailing call.** Two calls end up too close together (see above).
5. **Losing `this` or return values.** Methods wrapped with debounce lose `this` if you use an arrow function and ignore it. This version is for plain functions; lodash forwards `this` with `fn.apply(this, args)`.
6. **Creating a new debounced function on every render** (React) or every request. Each one has its own timer, so nothing is ever debounced. Create it once.
7. **Testing with real timers.** Tests become slow and flaky. Use fake timers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| once, after the wait, latest args | Core trailing behaviour (mistake 2). |
| every call restarts the wait | The timer is reset, checked at 199 and 200 ms. |
| separate bursts | State is reset after a burst. |
| never called / negative wait | Edge case and validation. |
| leading, single call not repeated | Mistake 1. |
| leading + trailing | First and last of a burst. |
| leading only, new burst fires again | The burst boundary is detected correctly. |
| `cancel` | Nothing runs later. |
| `flush` | Runs now, returns the result, nothing runs later. |
| `maxWait` | Forced calls during a burst that never goes quiet, with the right args. |
| throttle leading + trailing | First call immediately, latest call at the window end (mistake 3). |
| throttle spacing under constant load | Mistake 4. |
| throttle `leading: false` | Waits for the window, and the invalid option combination is rejected. |
| return values | The wrapper returns the latest real result. |
| `maxWait < waitMs` | Validation. |

## How to test

```bash
cd practice/sde
npm test -- 016
npx vitest 016                  # watch mode
npx vitest run 016 -t "L2"      # one level
npm run test:solution -- 016
```

## Follow-up questions to expect

- **"Debounce or throttle for search-as-you-type?"** Debounce (around 200 to 300 ms), so you send one request when the user pauses. Also cancel the previous in-flight request with an `AbortController`, or ignore stale responses, so an old slow response can't overwrite a newer one.
- **"Debounce or throttle for scroll-based analytics or infinite scroll?"** Throttle. You want regular updates while scrolling, not one update after the user stops.
- **"Where does this show up on the backend?"** Coalescing many "config changed" events into one reload, batching writes (flush every 100 ms or every 1,000 items, which is debounce with `maxWait`), and limiting log spam ("print this warning at most once a minute").
- **"How would you debounce an async function?"** Return a promise from the wrapper that resolves when the real call finishes. All callers in the same burst share that promise. Libraries like `p-debounce` do this. Also decide what happens if a new burst starts while the previous call is still running.
- **"How is this different from a rate limiter?"** A throttle drops or merges extra calls. A rate limiter (questions 005 and 006) usually rejects extra requests with an error so the client can retry. Throttle suits UI events and internal work, a rate limiter suits APIs shared by many clients.
