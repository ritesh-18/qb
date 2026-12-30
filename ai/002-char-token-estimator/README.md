# 002 · Token Estimator and Budget Checker

**Topic:** tokens, context windows, pricing · **Why it matters:** before you call a model you need a fast answer to "will this fit, and what will it cost?", often in places where loading a real tokenizer is too slow or not possible.

Build a heuristic token estimator, a context-window checker and a cost calculator in pure TypeScript. Write your code in `src/index.ts`.

```bash
npm test -- 002
npm run test:solution -- 002
```

---

## L1 · Heuristic token estimates

```ts
estimateTokens('hello world', 'chars');   // 3   (11 chars / 4 = 2.75, rounded up)
estimateTokens('one two three', 'words'); // 4   (3 words * 1.3 = 3.9, rounded up)
estimateTokens('你好世界');                // 4   (default method is 'max')
countWords('  a  b\nc ');                 // 3
```

- `countWords(text): number` counts runs of non-whitespace characters (`/\S+/g`).
- `estimateTokens(text, method: 'chars' | 'words' | 'max' = 'max'): number`
  - `'chars'`: walk the text by **code point** (use `for...of`, not `text.length`) and add a weight per code point, then round **up**:
    - ASCII (code point ≤ `0x7F`, including spaces and newlines): `0.25`
    - CJK (Hiragana/Katakana `U+3040–U+30FF`, Han `U+3400–U+4DBF` and `U+4E00–U+9FFF`, Hangul `U+AC00–U+D7AF`) and emoji (`\p{Extended_Pictographic}`): `1`
    - any other code point (Devanagari, Cyrillic, accented letters...): `0.5`
  - `'words'`: `ceil(countWords(text) * 1.3)`.
  - `'max'`: the larger of the two. Over-estimating is safer than under-estimating.
- Empty text is `0` tokens with every method.

## L2 · Does it fit the context window?

```ts
type ModelInfo = { contextWindow: number; maxOutputTokens?: number; inputPer1M: number; outputPer1M: number; cachedInputPer1M?: number };
const budget = new TokenBudget(models, { estimate?: (text) => number, safetyMargin?: number });
```

- The constructor takes a model table (name → `ModelInfo`). `estimate` defaults to `estimateTokens(text)` (method `'max'`). `safetyMargin` defaults to `0` and must be in `[0, 1)`, otherwise throw a `RangeError`.
- `promptTokens(prompt)` = `ceil(estimate(prompt) * (1 + safetyMargin))`. Watch out for floating point: `50 * 1.1` must give `55`, not `56`.
- `check(model, prompt, maxOutputTokens): FitResult` returns `{ fits, reason, promptTokens, outputTokens, total, remaining }`:
  - `total = promptTokens + maxOutputTokens`, `remaining = contextWindow - total` (may be negative).
  - `reason` is `'output-limit'` if the model has `maxOutputTokens` and the request asks for more, else `'context'` if `remaining < 0`, else `'ok'`. `fits` is `reason === 'ok'`.
  - Unknown model: throw an `Error` whose message contains `unknown model`. `maxOutputTokens` that is negative or not an integer: `RangeError`.
- `maxPromptTokens(model, maxOutputTokens)` = `contextWindow - maxOutputTokens`, never below `0`.

## L3 · What will it cost?

```ts
type Usage = { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
budget.cost('big', { inputTokens: 1_000_000, outputTokens: 100_000 }); // { input: 3, cachedInput: 0, output: 1.5, total: 4.5 }
```

- `cost(model, usage): { input, cachedInput, output, total }` in dollars. Prices are per **1 million** tokens.
- `cachedInputTokens` is a **subset** of `inputTokens` (this is how providers report prompt-cache hits). Uncached input is billed at `inputPer1M`, cached input at `cachedInputPer1M`, or at `inputPer1M` if the model has no cached price.
- Throw a `RangeError` if any count is negative or if `cachedInputTokens > inputTokens`.
- `worstCaseCost(model, prompt, maxOutputTokens)`: the cost with `promptTokens(prompt)` input tokens and the whole `maxOutputTokens` used, no cache.
- `cheapestFitting(prompt, maxOutputTokens)`: the name of the model with the lowest worst-case cost among those where `check(...).fits`. On a tie, the model listed first in the table wins. `null` if no model fits.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
