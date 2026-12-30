# 094 · Synthetic Eval Set Generator

**Topic:** evaluation · **Why it matters:** you can't improve a RAG system you can't measure, and nobody has a labelled test set on day one. Generating question-answer pairs from your own documents with an LLM is how most teams bootstrap one.

Build a pipeline that asks an LLM (a mock in the tests) to write QA pairs for each chunk of your documents, cleans them up, and balances the final set. Write your code in `src/index.ts`.

```bash
npm test -- 094
npm run test:solution -- 094
```

```ts
type Chunk = { id: string; docId: string; text: string };
type Difficulty = 'easy' | 'medium' | 'hard';
type QAPair = { question: string; answer: string; chunkId: string; docId: string; difficulty: Difficulty };
type Complete = (prompt: string) => Promise<string>;
```

---

## L1 · Create QA pairs from chunks

```ts
const { pairs, failures } = await generateQA(chunks, llm, { perChunk: 3 });
// pairs: [{ question: 'How long do refunds take?', answer: '7 days', chunkId: 'c1', docId: 'refunds', difficulty: 'easy' }, ...]
// failures: ids of chunks whose reply could not be used
```

- `buildPrompt(chunk, n)` returns a prompt that contains the exact phrase `` `Write ${n} question-answer pairs` ``, the word `JSON`, and the chunk's full text.
- `parsePairs(raw, chunk): QAPair[] | null` parses one LLM reply:
  - Strip a surrounding Markdown code fence (```` ``` ```` or ```` ```json ````) if there is one.
  - If the text isn't valid JSON or isn't an **array**, return `null`.
  - Skip items that aren't objects, or whose `question` or `answer` isn't a non-empty string (after trimming).
  - Trim `question` and `answer`. `difficulty` must be `easy`, `medium` or `hard`; anything else (or missing) becomes `medium`.
  - Attach `chunkId` and `docId` from the chunk.
- `generateQA(chunks, llm, { perChunk })`:
  - Call `llm(buildPrompt(chunk, perChunk))` for each chunk **in order**, one at a time.
  - Keep at most `perChunk` pairs per chunk (the first ones).
  - If the call rejects or `parsePairs` returns `null`, add the chunk's id to `failures` and continue.
  - `perChunk` must be a positive integer, otherwise reject with a `RangeError`.

## L2 · Dedupe and filter low quality

- `normalizeQuestion(text)`: lowercase, replace every character that isn't a letter, digit or whitespace with a space, collapse whitespace, trim. `'  What is   RAG?! '` → `'what is rag'`.
- `jaccard(a, b)`: Jaccard similarity of the two sets of normalized words, `|A ∩ B| / |A ∪ B|`. Two empty strings → `1`.
- `filterPairs(pairs, chunks, { minQuestionWords = 4, minGrounding = 0.5, dupThreshold = 0.8 })` returns `{ kept, rejected }`. Check each pair in input order and reject it with the **first** reason that applies:
  1. `'not-a-question'`: the trimmed question doesn't end with `?`.
  2. `'too-short'`: the question has fewer than `minQuestionWords` normalized words.
  3. `'empty-answer'`: the normalized answer is empty.
  4. `'answer-in-question'`: the normalized answer appears in the normalized question as **whole words** (the question gives the answer away).
  5. `'ungrounded'`: fewer than `minGrounding` of the answer's normalized words (as a fraction) appear among the words of the pair's own chunk. An unknown `chunkId` counts as 0.
  6. `'duplicate'`: `jaccard(question, k.question) >= dupThreshold` for some already **kept** pair `k`.
- `rejected` is a list of `{ pair, reason }`, in input order. `kept` keeps input order.

## L3 · Balance by document and difficulty

- `stats(pairs)` returns `{ [docId]: { easy, medium, hard } }` counts. Empty input → `{}`.
- `balance(pairs, { perDoc })` returns at most `perDoc` pairs **per document**:
  - Group by `docId`, documents in first-seen order.
  - Within a document, keep one queue per difficulty (input order) and take round-robin `easy → medium → hard → easy → ...`, skipping empty queues, until `perDoc` are taken or all queues are empty.
  - The output is document by document, in the order taken.
  - `perDoc` must be a positive integer, otherwise throw a `RangeError`.
- `buildEvalSet(chunks, llm, { perChunk, perDoc, ...filterOptions })` runs `generateQA → filterPairs → balance` and resolves with `{ pairs, rejected, failures, stats }`, where `stats` describes the final `pairs`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
