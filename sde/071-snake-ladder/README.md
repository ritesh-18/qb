# 071 · Snake and Ladder Game (LLD)

**Topic:** low-level design, game modelling, testable randomness · **Asked at:** LLD rounds at Flipkart, Swiggy, Zomato, Paytm, MPL and other gaming companies (often as a 60–90 minute machine-coding round)

Build a Snake and Ladder engine with injected dice, so every game is reproducible in tests. Then support several dice and a finishing order, and finally the house rules people argue about at home: exact roll to finish, extra turn on a six, and the three-sixes penalty. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 071                # your code
npm run test:solution -- 071   # the reference solution
```

---

## L1 · Board, players, injected dice

```ts
const g = new Game({
  players: ['asha', 'ravi'],
  dice: () => 1 + Math.floor(Math.random() * 6),   // tests pass a scripted dice instead
  snakes: { 17: 7, 99: 2 },
  ladders: { 4: 14, 40: 82 },
});
g.play();  // { player: 'asha', rolls: [4], roll: 4, from: 0, to: 14, event: 'ladder', won: false, extraTurn: false, penalty: false }
```

- Squares run from 1 to `size` (default 100). Everyone starts at 0, off the board.
- Validation (in the constructor):
  - fewer than 2 players → `Error` containing `2 players`; repeated names → `Error` containing `duplicate`
  - a snake must go **down** (`1 <= tail < head < size`), a ladder must go **up** (`1 <= bottom < top <= size`), otherwise `RangeError`
  - two jumps starting on the same square → `Error` containing `conflict`
  - a jump that ends where another starts → `Error` containing `chain`
- `play()` plays one turn for `currentPlayer`: roll, move to `from + roll`, then follow a snake or ladder **once** if the square has one. If `from + roll` is past `size`, the player lands on `size` (L3 changes this). Landing on `size` means `won: true`.
- `dice()` must return an integer 1..6, otherwise `play` throws a `RangeError`.
- Turns go round in the `players` order. `position(player)` (unknown names throw `unknown player`), `currentPlayer` (`null` when the game is over), and `winner` (first to finish, or `null`).
- With 2 players, the game is over as soon as one wins. `play()` after the game is over throws an `Error` containing `game over`.

## L2 · Several dice and finishing order

- `diceCount` (default 1): call `dice()` that many times. `rolls` lists them, `roll` is the sum.
- The game doesn't stop at the first winner. Finished players are **skipped** in the turn order. When only one player is left, they're added last and the game is over (`isOver`).
- `rankings()` returns the finishing order so far (all players once the game is over).

## L3 · House rules (all off by default)

- `exactFinish`: if `from + roll > size`, the player doesn't move (`to === from`, no snake or ladder).
- `extraTurnOnSix`: if any die shows 6 and the player didn't just win, they play again (`extraTurn: true`).
- `threeSixesPenalty` (only with `extraTurnOnSix`): on the **third** six in a row within one player's streak of extra turns, the player goes back to where they were **before the first six** of that streak, gets `penalty: true` and `extraTurn: false`, and the turn passes to the next player. The streak resets whenever a turn doesn't show a six, and whenever the turn passes.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
