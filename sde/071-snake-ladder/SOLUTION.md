# 071 · Snake and Ladder Game (LLD): Solution and analysis

## Why interviewers ask this

- **It's a favourite machine-coding problem.** Many Indian companies (Flipkart, Swiggy, and gaming companies such as MPL) run a 60–90 minute round where you build a small, working, extensible program. Snake and Ladder is small enough to finish and has enough rules to show whether your code bends or breaks when requirements change.
- **Testable randomness is the hidden lesson.** If the code calls `Math.random()` directly, you can't write a test for "a snake at 17 sends you to 7" without luck. Injecting the dice (dependency injection) makes every scenario reproducible. Interviewers notice when you do this unprompted.
- **House rules test extensibility.** "Now add: exact roll to finish. Now: extra turn on a six. Now: three sixes and you lose the turn." A design with one tidy `play()` that applies rules in a clear order handles these without becoming spaghetti.

**At SDE-2 level, they expect you to:** produce a working game quickly, validate the board, keep state minimal (positions, turn index, finished list), inject the dice, and add rules as configuration rather than copies of the game loop. Clear tests for each rule are part of a strong answer.

## The key idea

**State is tiny; a turn is a fixed pipeline.**

```
state:  positions: Map<player, square>     turn: index into players
        jumps: Map<start, {to, kind}>      finished: string[]
        sixStreak, streakStart             (for the L3 penalty)

play():
  1. roll diceCount dice, validate
  2. third six in a row?  → back to streakStart, pass the turn, done
  3. target = from + roll
  4. past the end?         → exactFinish ? stay : land on size
  5. snake or ladder here? → jump once
  6. reached size?         → finished.push(player); last one left also finishes
  7. six and not won?      → extra turn, else pass the turn (skip finished players)
```

Each house rule touches exactly one step. That's what makes the rules easy to add and easy to test on their own.

**Snakes and ladders are the same thing:** a jump from one square to another. One `Map<number, {to, kind}>` handles both, and lookups are O(1).

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Board, turns, jumps, winning | Jumps in one map. Validate at construction (direction, range, conflicts, chains) so `play()` can trust the board. Dice injected as `() => number`. |
| L2 | Several dice, finishing order | `rolls` array plus `roll` sum. Finished players are skipped by `advance()`. The last player is ranked automatically. |
| L3 | Exact finish, extra turn, three-sixes penalty | Rules are boolean options checked at one step each. The penalty needs two extra fields (`sixStreak`, `streakStart`) and nothing else. |

### Why forbid chains?

If a ladder ends on a snake's head, do you follow the snake too? Different families say different things, and following chains risks infinite loops (a ladder to a snake back to the ladder). Rejecting chains at construction keeps "jump once" unambiguous. If an interviewer wants chains, follow jumps in a loop with a visited set.

### Why does the last player get ranked automatically?

Once one player is left, there's nobody to play against, so the game is over. Adding them to `rankings()` makes the result complete (`['a', 'b', 'c']`) and lets callers simply loop `while (!g.isOver) g.play()`.

### Why is the dice a function, not a class?

`() => number` is the smallest interface that works. Tests pass a scripted list; production passes `Math.random`, or a server-side cryptographic random source for real-money games. You could wrap it in a `Dice` class later without changing the game.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// Third six in a row: undo the whole streak and pass the turn.
if (this.extraTurnOnSix && this.threeSixesPenalty && six && this.sixStreak === 2) {
  this.positions.set(player, this.streakStart);
  this.sixStreak = 0;
  this.advance();
  return { ...base, to: this.streakStart, event: null, won: false, extraTurn: false, penalty: true };
}
if (six && this.sixStreak === 0) this.streakStart = from;

let to = from + roll;
if (to > this.size) to = this.exactFinish ? from : this.size;
const jump = to !== from ? this.jumps.get(to) : undefined;
if (jump) { to = jump.to; event = jump.kind; }

const won = to === this.size;
// ...record finish; rank the last player automatically...
const extraTurn = this.extraTurnOnSix && six && !won;
if (extraTurn) this.sixStreak++; else { this.sixStreak = 0; this.advance(); }

private advance(): void {
  if (this.isOver) return;
  do { this.turn = (this.turn + 1) % this.players.length; }
  while (this.finished.includes(this.players[this.turn]!));
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| Constructor | O(J + P) | J = snakes + ladders, P = players. |
| `play` | O(D + P) | D = dice per turn. `advance` skips finished players; `finished.includes` is O(P), fine for board games. Use a `Set` for many players. |
| `position`, `winner`, `isOver` | O(1) | |
| Space | O(J + P) | |

## Common mistakes

1. **Calling `Math.random()` inside the game.** Nothing about snakes, ladders or winning can be tested reliably.
2. **Separate code for snakes and ladders.** They're both "jump from A to B".
3. **No board validation.** A "snake" that goes up, a snake on square 100, or two jumps on one square cause confusing bugs at play time.
4. **Stopping the game at the first winner** when the requirement is a full finishing order, or never ending because the last player has nobody to beat.
5. **Turn order that doesn't skip finished players**, so a winner keeps "playing".
6. **Getting the three-sixes rule wrong**: sending the player back only to the start of the third roll, or giving them another turn afterwards.
7. **Copying the game loop for each rule variant.** Rules should be options on one pipeline.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| players take turns | Turn order and the result shape. Uses a scripted dice (mistake 1). |
| ladders and snakes | One jump mechanism for both (mistake 2). |
| reaching or passing the end wins | Default overshoot rule and game over. |
| a ladder to the last square wins | Jumps and winning interact correctly. |
| validates the board | Direction, range, conflict and chain checks, plus a bad dice value (mistake 3). |
| several dice | `rolls` vs `roll`. |
| keeps playing after the first winner | Skipping finished players and automatic last place (mistakes 4 and 5). |
| seeded dice gives a reproducible game | Whole-game determinism with a seeded generator. |
| exact finish | Overshoot means no move. |
| extra turn on six / no extra turn on a winning six | The streak rules. |
| three sixes undo the streak | Back to the square before the first six, and the turn passes (mistake 6). |
| without the penalty, sixes keep coming | The rules are independent options (mistake 7). |

## How to test

```bash
cd practice/sde
npm test -- 071
npx vitest 071                  # watch mode
npx vitest run 071 -t "L2"      # one level
npm run test:solution -- 071
```

## Follow-up questions to expect

- **"Make it multiplayer online."** Run the game on the server, never on the client, so nobody can fake a roll. Clients send "roll" for their turn; the server checks it's their turn, rolls with a secure random source, applies the turn, and broadcasts the `TurnResult` over WebSockets. Persist each turn as an event so a crashed server can rebuild the game (question 046).
- **"Prove the dice is fair for a real-money game."** Use a commit-reveal scheme: publish a hash of a server seed before the game, combine it with a client seed for each roll, and reveal the server seed afterwards so players can verify every roll. Gaming regulators also certify the random number generator.
- **"Add power-ups (a shield against one snake) or a bigger board."** Add a step to the pipeline: before applying a snake, check the player's shield. A bigger board is just `size`. Because each rule is one step, these don't disturb the others.
- **"How would you test the probability of finishing in N turns?"** Run many simulated games with a seeded random dice and collect statistics. Or model the board as a Markov chain (squares are states, the dice gives transition probabilities) and compute the expected number of turns exactly.
- **"Undo the last move."** Store each `TurnResult` plus the turn index and streak fields before the move. Undo restores them. That's the memento pattern, and question 083 (text editor undo) covers it in depth.
