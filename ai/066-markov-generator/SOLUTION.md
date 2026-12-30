# 066 · Markov text generator: Solution and analysis

## Why interviewers ask this

- **It's sampling with all the real knobs.** Temperature, stop sequences and a maximum length are exactly the parameters you pass to an LLM API. Implementing them on a tiny model shows you know what they do, not just their names.
- **Memorisation is a real product risk.** Models can reproduce training data word for word: code with a licence, someone's personal data, copyrighted text. GitHub Copilot added a filter that blocks suggestions matching public code. Our `maxOverlap` rule is a small version of that idea.
- **It tests determinism and API design.** An injected `rng`, a clear stop reason in the result, copies instead of exposed internals, and validation that explains itself.

**What's expected from a 2-year AI engineer:** a correct chain (L1), a generator whose output is reproducible and whose stop reason is visible (L2), and temperature plus copy prevention with the edge cases handled (L3), including why `maxOverlap` must be greater than `order`.

## The key idea

### The chain
A state is the last `order` words. The chain stores how often each next word followed that state:

```
"the cat sat on the mat", order 1
the → { cat: 1, mat: 1 }
cat → { sat: 1 }
sat → { on: 1 }
on  → { the: 1 }
```

Generation is a walk: look at the current state, sample a next word, slide the state forward.

### Temperature on counts
LLMs apply temperature to logits: `softmax(logits / T)`. With counts, the same effect is `weight = count^(1/T)`, because `count^(1/T) = exp(log(count) / T)`, so `log(count)` plays the role of the logit.

```
counts a:9 b:1
T = 1    → weights 9 : 1        → a 90%
T = 0.05 → weights 9^20 : 1     → a ~100%   (near-greedy)
T = 100  → weights 1.022 : 1    → a ~51%    (near-uniform)
```

Divide by the largest count first: `(count / max)^(1/T)`. The ratio is the same, but the largest weight is 1, so nothing overflows to `Infinity` when `T` is tiny.

### No long copies
Collect every run of `maxOverlap + 1` consecutive training words. Before sampling, drop any candidate that would complete one of those runs. Any `order + 1` words in a row always exist in training (that's how the chain was built), so the limit must be above `order`, or nothing could ever be generated.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Chain of order n | Per-text transitions; start states; copies out; first-seen order kept by `Map`. |
| L2 | Generation | Injected `rng`; stop reason in the result; stop tokens matched with `endsWith` so punctuation attached to words works. |
| L3 | Temperature, copy guard | Normalise before the power; filter candidates before sampling; `'overlap'` as its own stop reason. |

**Why return `stoppedBy`?** In LLM APIs the equivalent is `finish_reason` or `stop_reason` (`stop`, `length`, ...). Products need it: a response cut off by the length limit should be continued or flagged, while one that hit a stop sequence is complete.

**Why filter instead of retrying?** Sampling, checking and re-sampling can loop forever when every option is forbidden. Filtering first is bounded and tells you clearly when nothing is allowed.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The loop and the weighted pick:

```ts
while (true) {
  if (words.length >= maxWords) return done('max');
  const next = this.chain.get(words.slice(-this.order).join(SEP));
  if (!next || next.size === 0) return done('dead-end');

  let candidates = [...next.entries()];
  if (forbidden && words.length >= maxOverlap!) {
    const tail = words.slice(-maxOverlap!);
    candidates = candidates.filter(([w]) => !forbidden.has([...tail, w].join(SEP)));
    if (candidates.length === 0) return done('overlap');
  }
  const word = pick(candidates, temperature, rng);
  words.push(word);
  if (stopTokens.some((s) => word.endsWith(s))) return done('stop');
}

function pick(candidates: Array<[string, number]>, temperature: number, rng: () => number): string {
  const max = Math.max(...candidates.map(([, c]) => c));
  const weights = candidates.map(([, c]) => Math.pow(c / max, 1 / temperature));
  // ...cumulative walk with rng() * total
}
```

The state key joins words with `'\u0000'`, a character that never appears in normal text, so `['a b', 'c']` and `['a', 'b c']` can't collide.

## Complexity

Let `W` be the total number of training words, `C` the number of candidates for a state, and `M = maxOverlap`.

- `train`: O(words × order).
- `transitions`: O(order + C) (the copy).
- `generate`: O(maxWords × (order + C × M)). The span set is built once per `M` in O(W × M) and cached until the next `train`.
- Memory: O(W × order) for the chain, plus O(W × M) for the span set.

## Common mistakes

1. Letting transitions cross from the end of one training text into the start of the next.
2. Using `Math.random()`, which makes bugs impossible to reproduce.
3. `count ** (1 / T)` without normalising, which overflows to `Infinity` (and then `NaN`) at low temperatures.
4. Allowing `temperature = 0`, which divides by zero. Treat greedy as a separate mode if you need it.
5. Retry loops for the copy rule that never end when every candidate is forbidden.
6. Allowing `maxOverlap <= order`, which forbids every possible output.
7. Returning internal `Map`s, so callers can corrupt the model.
8. Joining state words with a space, so a word containing a space (after a different tokeniser) breaks keys.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| order 1 and order 2 transitions | Correct state size and counting. |
| start states, short texts ignored | Training edge rules. |
| copies, not internals | Encapsulation. |
| order and state validation | Specific `RangeError`s. |
| rng and first-seen order | The exact sampling rule, and `dead-end`. |
| maxWords | Includes start words; `max` reason. |
| stop tokens | `endsWith` match; stop word kept; custom `start`. |
| same seed | Determinism. |
| untrained, bad start, bad maxWords | Input validation. |
| temperature 1, low, high | Temperature reshapes the distribution as expected, without overflow. |
| overlap stop | The `overlap` reason when everything is forbidden. |
| never copies more than maxOverlap words | The guard holds over 200 generations and still produces text. |

## How to test

```bash
cd practice/ai
npm test -- 066
npx vitest 066                  # watch mode
npx vitest run 066 -t "L2"      # one level
npm run test:solution -- 066
```

## Follow-up questions to expect

- **"How would you check an LLM's output for copied training data?"** Build an n-gram index (or a suffix array) over the sensitive corpus and look up long n-grams of the output. Flag or block matches above a length, as Copilot's public-code filter does.
- **"What do top-k and top-p add?"** Top-k keeps the k most likely candidates. Top-p keeps the smallest set whose probabilities add up to p. Both cut the long tail of unlikely words that temperature alone still samples sometimes.
- **"Why is a stop sequence matched on generated text, not tokens?"** A stop string like `"\n\nUser:"` can be split across tokens. Providers check the decoded text and trim the stop string from the output.
- **"How would you make generation reproducible in production?"** Log the seed, model version, temperature and full prompt. With LLM APIs, pass `seed` where supported and accept that it's best effort.
- **"Why do Markov chains produce nonsense on long text?"** They only see the last `order` words. Raising the order makes the text more fluent but copies more training text, which is the same trade-off the copy guard manages.
