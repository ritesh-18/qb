# 073 · Async Iterator Utilities for Streams

**Topic:** async iterables, stream composition · **Why it matters:** LLM SDKs return token streams as async iterables. Real features need to transform them, combine several of them, send one stream to two places, and give up on a stream that stalls.

Write a small library of stream operators. Write your code in `src/index.ts`.

```bash
npm test -- 073
npm run test:solution -- 073
```

---

## L1 · map, filter, take, toArray

```ts
const tokens = llm.stream(prompt);                     // AsyncIterable<string>
const firstTen = take(filter(tokens, (t) => t !== ''), 10);
console.log((await toArray(firstTen)).join(''));
```

- `map(src, fn)` yields `await fn(item, index)` for each item. `fn` may be sync or async. `index` starts at 0.
- `filter(src, pred)` yields the items where `await pred(item, index)` is truthy.
- `take(src, n)` yields at most `n` items. It must **not** pull item `n + 1` from the source, and it must **close the source** (call its `return()`) when it stops early. `take(src, 0)` pulls nothing. `n` must be a non-negative integer, otherwise `take` throws a `RangeError` **when called** (not on first iteration).
- `toArray(src)` collects everything into an array.
- All operators are lazy: they only pull from `src` when their own consumer pulls.

## L2 · merge and tee

- `merge(...sources)` yields items from all sources **in the order they arrive**. It ends when every source has ended. If any source throws, `merge` throws that error and closes the other sources. Merging zero sources gives an empty stream.
- `tee(src, n = 2)` returns `n` async iterables. Each one yields **every** item of `src`, in order.
  - The source is pulled **once per item**, no matter how many branches read it.
  - A slow branch gets its items from a buffer, so one branch can finish before another starts.
  - The source is closed only when **every** branch has stopped (finished or broken out of).
  - `n` must be an integer ≥ 1, otherwise `RangeError`.

## L3 · Per-chunk timeout and abort

- `withTimeout(src, ms)` throws a `TimeoutError` if any single chunk takes longer than `ms` to arrive. The timer restarts for every chunk and is not running while the consumer handles a chunk. On timeout, close the source. `ms` must be a positive finite number, otherwise `RangeError` when called.
- `withAbort(src, signal)` passes items through until `signal` aborts. Then the pending `next()` rejects with an `AbortError` (whose `name` is `'AbortError'`) **right away**, without waiting for the source, and the source is closed. If the signal is already aborted, the first `next()` rejects without pulling from the source.
- Neither may leave unhandled promise rejections behind.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
