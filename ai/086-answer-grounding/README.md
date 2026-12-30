# 086 · Grounding Checker

**Topic:** hallucination detection · **Why it matters:** a RAG answer can sound right and still contain a number or a name that is in none of the sources. A cheap, deterministic check catches many of these before the user sees them, and costs no extra model call.

Build a checker that scores how well each sentence of an answer is supported by the retrieved sources, then adds checks for numbers and names. Everything is plain string processing. Write your code in `src/index.ts`.

```bash
npm test -- 086
npm run test:solution -- 086
```

---

## L1 · Sentence-to-chunk overlap score

```ts
const r = checkGrounding('The refund window is 30 days. Refunds take forever.', sources);
r.sentences[0]; // { text: 'The refund window is 30 days.', score: 1, supported: true, ... }
r.grounded;     // false
```

- `splitSentences(text)`: split where `.`, `!` or `?` is followed by whitespace (so `3.5` stays whole), trim each piece, drop empty pieces.
- `contentWords(text)`: lowercase, then take tokens matching `[a-z]+` or a number `\d+(,\d{3})*(\.\d+)?`. Remove the commas from numbers (`1,200` → `1200`). Drop words in the exported `STOPWORDS`. Return unique words in order of first appearance.
- `sentenceSupport(sentence, sources)`: let `W` be the sentence's content words. If `W` is empty, return `1`. Otherwise split **every source into sentences**, and return the **maximum**, over all source sentences, of (number of words of `W` in that source sentence) / `|W|`. No sources → `0`.
- `checkGrounding(answer, sources, { threshold = 0.5 })` returns:
  - `sentences`: one report per answer sentence: `{ text, score, supported, unsupportedNumbers, unsupportedEntities }`. At L1, `supported` is `score >= threshold`, and the two lists are empty.
  - `score`: the mean sentence score (`1` for an answer with no sentences).
  - `grounded`: `true` when every sentence is supported.
  - `unsupportedNumbers`, `unsupportedEntities`: see below (empty at L1).

## L2 · Numeric claim check

- `extractNumbers(text)` returns `{ raw, value }` for each match of `\d+(,\d{3})*(\.\d+)?%?` that is **not** touching a letter, digit or `.` on the left, and not touching a letter or digit on the right. So `v2` and `5th` are skipped. `value` is the number with commas and `%` removed: `'1,200'` → `1200`, `'3.50'` → `3.5`, `'45%'` → `45`.
- A number in an answer sentence is supported if some source contains a number with the **same value**.
- A sentence's `unsupportedNumbers` lists the `raw` text of its unsupported numbers (unique). A sentence with any unsupported number is **not supported**, whatever its score.
- The report's `unsupportedNumbers` is the unique list across all sentences, in order.

## L3 · Flag hallucinated entities

`extractEntities(text)`: go sentence by sentence. Split on whitespace, and strip leading and trailing non-alphanumeric characters from each token.

- An entity is a run of consecutive **capitalised** words (matching `^[A-Z][A-Za-z0-9&'-]*$` after stripping).
- A token that ends with `, . ; : ! ? ) "` ends the run after that word.
- If the run starts the sentence and its first word is a stopword (like `The`), drop that word.
- Skip runs that are only stopwords (like `I`), and skip a run that is a **single word at the start of a sentence**, since that is usually an ordinary word.
- Return unique entities in order.

In `checkGrounding`, an entity is supported if it appears in some source **case-insensitively as a whole phrase** (not inside a longer word). A sentence with an unsupported entity is not supported. The report's `unsupportedEntities` is the unique list across sentences.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
