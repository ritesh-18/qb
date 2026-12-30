# 017 · Citation Verifier

**Topic:** groundedness, hallucination checks · **Why it matters:** a citation that points at a source which doesn't say the thing is worse than no citation, because users trust it. A cheap automatic check catches many of these before the answer reaches the user.

Given an LLM answer with `[n]` markers and the numbered sources it was given, check which sentences are actually supported. Pure TypeScript, no LLM. Write your code in `src/index.ts`.

```bash
npm test -- 017
npm run test:solution -- 017
```

---

## L1 · Parse citations

```ts
parseCitations('Paris is the capital of France [1]. It has the Louvre [2][3].');
// [ { index: 0, text: 'Paris is the capital of France.', citations: [1] },
//   { index: 1, text: 'It has the Louvre.', citations: [2, 3] } ]
```

- `splitSentences(text)`: split **after** `.`, `!` or `?` (and any citation markers right after it) where whitespace follows, **unless** the next character is `[`. Trim each part and drop empty ones.
  - `'One. Two! Three? Four'` → `['One.', 'Two!', 'Three?', 'Four']`
  - `'Paris is in France. [1] It is big [2].'` → `['Paris is in France. [1]', 'It is big [2].']` (a marker after the full stop belongs to the sentence before it)
- `parseCitations(answer): CitedSentence[]` with `{ index, text, citations }`:
  - Markers are `[n]` or grouped `[n, m, ...]`. `citations` lists each number once, in order of first appearance.
  - `text` is the sentence with the markers removed, whitespace collapsed to single spaces, no space before `. ! ? , ; :`, and trimmed.

## L2 · Verify that ids exist and the text supports the sentence

- `STOPWORDS` is given to you in the starter.
- `contentWords(text)`: lowercase, split on `/[^\p{L}\p{M}\p{N}]+/u`, drop empty strings and stopwords, keep each word **once** in order of first appearance.
- `overlapScore(sentence, source)`: the fraction of the sentence's content words that also appear among the source's content words. `0` if the sentence has no content words.
- `verifyCitations(answer, sources, { threshold = 0.5 })` with `sources: { id: number; text: string }[]` returns, for each sentence, the `CitedSentence` fields plus:
  - `missingIds`: cited numbers with no source of that id.
  - `bestScore` / `bestSourceId`: the highest `overlapScore` among the cited sources that exist (ties: the first in citation order). `0` and `null` if none exist.
  - `supported`: `bestSourceId !== null && bestScore >= threshold`.
- `threshold` must be in `[0, 1]`, or throw a `RangeError`.

## L3 · Report unsupported sentences

`report(answer, sources, { threshold = 0.5, requireCitation = true }): { sentences, unsupported, supportRate }`

- `sentences`: the output of `verifyCitations`.
- `unsupported`: `{ index, text, bestScore, reason }` for every counted sentence that isn't supported, in sentence order. `reason` is:
  - `'no-citation'`: the sentence cites nothing,
  - `'missing-source'`: it cites only ids that don't exist,
  - `'low-overlap'`: at least one cited source exists, but the best score is below the threshold.
- With `requireCitation: false`, sentences without citations are **not counted** at all (not unsupported, not in the rate).
- `supportRate` = supported ÷ counted sentences. If nothing is counted, it's `1`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
