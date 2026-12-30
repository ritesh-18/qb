# 033 · Real-time leaderboard

**Topic:** ordered data structures, ranking · **Asked at:** Dream11, MPL, Zynga, Riot Games, Amazon, Uber

Build a game leaderboard: add points, get the top players, and find any player's rank, fast. Then add daily and weekly boards. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 033                  # your code
npm run test:solution -- 033     # the reference solution
```

---

## L1 · addScore, top, rank

```ts
const lb = new Leaderboard();
lb.addScore('asha', 30);    // 30
lb.addScore('ravi', 50);    // 50
lb.addScore('asha', 25);    // 55  (points add up)
lb.top(2);    // [{ player: 'asha', score: 55, rank: 1 }, { player: 'ravi', score: 50, rank: 2 }]
lb.rank('ravi');   // 2
```

- `addScore(player, points)` adds `points` (may be negative) to the player's total and returns the new total. A new player starts at 0. `points` must be a finite number, or throw a `RangeError`.
- `score(player)` returns the total, or `undefined` for an unknown player.
- `top(k)` returns up to `k` entries `{ player, score, rank }`, best first. `rank` is 1-based. `k` must be a non-negative integer, or throw a `RangeError`.
- `rank(player)` returns the 1-based rank, or `undefined`.
- `size` is the number of players.

## L2 · Ties by achievement time, and O(log n)

- The constructor takes `{ now?: () => number }` (default `Date.now`). The tests pass in a fake clock.
- When two players have the **same score**, the one who **reached that score earlier** ranks higher. Every `addScore` call sets the player's achievement time to `now()`, even if the score ends up where it was before.
- If two updates happen at the same `now()`, the earlier call ranks higher. Ranks are always distinct: 1, 2, 3, ...
- Add `remove(player)`, which returns `true` if the player existed.
- `addScore`, `rank` and `remove` must be **O(log n)**, and `top(k)` O(k log n) or better. Sorting the whole board on every call is too slow (100k updates with rank queries must finish in well under 1.5 s).

## L3 · Daily and weekly boards, around-me view

- `score`, `rank` and `top` take an optional `period: 'all' | 'day' | 'week'` (default `'all'`).
  - `'day'` counts only points scored during the current UTC day (the day that contains `now()`).
  - `'week'` counts only points scored during the current UTC week, which starts on **Monday 00:00 UTC**.
  - Inside a window, ties are broken the same way, using the time of the player's last update in that window.
  - A player with no points in the current window doesn't appear on that board.
- `around(player, n, period?)` returns the player's entry plus up to `n` entries above and `n` below, in rank order. It clips at the top and bottom of the board, returns `[]` if the player isn't on that board, and throws a `RangeError` for a negative or non-integer `n`.
- `remove(player)` removes the player from every board.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
