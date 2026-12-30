# 066 · Markov text generator

**Topic:** text generation and sampling · **Why it matters:** a Markov chain is the simplest generator you can fully control. Temperature, stop sequences and "don't copy the training data" are the same knobs and worries you have with LLMs.

Build a word-level Markov chain, generate text from it with a seeded random number generator, then add temperature and a rule that stops it from copying long runs of its training text. Write your code in `src/index.ts`.

```bash
npm test -- 066
npm run test:solution -- 066
```

---

## L1 · Build a chain of order n

```ts
const m = new MarkovChain(1);
m.train('the cat sat on the mat');
m.transitions(['the']);  // Map { 'cat' => 1, 'mat' => 1 }
m.startStates;           // [['the']]
```

- `new MarkovChain(order = 1)`. `order` is the number of words in a state. It must be a positive integer, or throw a `RangeError`.
- `train(text)` splits on whitespace (ignoring empty pieces). Each text is separate: no transition crosses from one text into the next.
  - For each run of `order` words followed by a next word, add 1 to that state's count for the next word.
  - Record the first `order` words as a **start state**.
  - A text with `order` words or fewer has no transition, so it's ignored completely (no start state either).
- `transitions(state: string[]): Map<string, number>` returns a **copy** of the next-word counts, in the order the next words were first seen. Unknown state: empty map. `state.length !== order` throws a `RangeError`.
- `startStates: string[][]` returns copies of the start states, in training order (duplicates kept).

## L2 · Generate with a seed and stop tokens

`generate(opts): { text, words, stoppedBy }` with `opts = { rng, maxWords = 50, start?, stopTokens = [] }`:

1. **Start.** If `start` is given, use it (it must have at least `order` words, or throw a `RangeError`). Otherwise pick `startStates[Math.floor(rng() * startStates.length)]`.
2. **Loop.** `words` begins as the start words.
   - If `words.length >= maxWords`, stop with `'max'`.
   - Look up the transitions of the last `order` words. If there are none, stop with `'dead-end'`.
   - **Sampling rule:** walk the candidates in first-seen order with running weights; pick the first where `rng() * totalWeight < runningSum`. At L2 the weight is the count.
   - Append the word. If it **ends with** any string in `stopTokens`, stop with `'stop'` (the word is kept).
3. Return `text` (words joined by one space), `words` and `stoppedBy`.

- `maxWords` must be a positive integer, or throw a `RangeError`.
- Calling `generate` on a chain with no start states (and no `start`) throws an `Error` whose message contains `"untrained"`.

## L3 · Temperature and avoiding copied spans

- `temperature` (default `1`): the weight of a candidate becomes `count ^ (1 / temperature)`. Low temperature favours the most common word; high temperature flattens towards uniform. It must be `> 0` and finite, or throw a `RangeError`. Your weights must not overflow to `Infinity` at very low temperatures.
- `maxOverlap` (optional): the output must never contain a run of **more than `maxOverlap`** consecutive words that appears in any single training text.
  - Before sampling, once `words.length >= maxOverlap`, remove every candidate `c` for which the last `maxOverlap` words plus `c` appear consecutively in a training text.
  - If no candidates are left, stop with `'overlap'`.
  - `maxOverlap` must be an integer **greater than** `order` (any `order + 1` words in a row always come from training), or throw a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
