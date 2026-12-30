# 016 · End-to-end RAG Pipeline (mock LLM)

**Topic:** retrieval-augmented generation · **Why it matters:** this is the core loop of most LLM products today: find relevant text, put it in the prompt, and make the model answer from it with citations, or say it doesn't know.

Build the orchestration layer. The retriever and the LLM are **injected functions**, so tests use mocks and no network. Write your code in `src/index.ts`.

```bash
npm test -- 016
npm run test:solution -- 016
```

```ts
type Chunk = { id: string; text: string; score: number };
type Retriever = (query: string, k: number) => Promise<Chunk[]>;
type Llm = (prompt: string) => Promise<string>;
export const REFUSAL = "I don't know based on the provided sources.";
```

---

## L1 · Retrieve → build prompt → call the LLM

```ts
const rag = new RagPipeline({ retriever, llm, k: 2 });
const res = await rag.answer('What is the capital of France?');
res.answer;   // 'Paris [1].'
res.chunks;   // the chunks that were in the prompt, in [1], [2] order
```

- `buildPrompt(question, chunks)` returns exactly these lines joined with `\n`:

  ```
  Answer the question using only the sources below. Cite sources by number, like [1]. If the sources do not contain the answer, say "I don't know based on the provided sources."

  Sources:
  [1] <text of chunk 1>
  [2] <text of chunk 2>

  Question: <question>
  Answer:
  ```

- `new RagPipeline({ retriever, llm, k = 4 })`. `k` must be a positive integer, or the constructor throws a `RangeError`.
- `answer(question)`:
  1. Trim the question. If it's empty, reject with an `Error` containing `"question"`, without calling anything.
  2. Call `retriever(question, k)`. Keep the retriever's order. Drop chunks whose `id` was already seen. Keep at most `k`.
  3. Call `llm(buildPrompt(question, chunks))` and trim the reply.
  4. Return a `RagAnswer` with `answer` and `chunks` (the L2/L3 fields are described below).

## L2 · Citations mapped to chunks and verified

- `parseCitations(answer, chunks): { citations, invalidCitations }`:
  - Find citation markers `[n]` and grouped markers `[n, m, ...]`.
  - `[n]` refers to `chunks[n - 1]`. A valid one becomes `{ n, chunkId }`. A number with no chunk (`0`, or more than `chunks.length`) goes into `invalidCitations`.
  - Each number appears **once**, in order of first appearance, in whichever list it belongs to.
- `answer()` also returns `citations`, `invalidCitations`, and `grounded`, which is `true` only when there is **at least one valid** citation and **no invalid** ones.

## L3 · Refuse on weak retrieval, answer as JSON

- Option `minScore`: chunks with `score < minScore` are dropped (after dedupe, before the `k` limit).
- If no chunks remain, **don't call the LLM**. Return `{ answer: REFUSAL, chunks: [], citations: [], invalidCitations: [], grounded: false, refused: true }`.
- If the LLM's trimmed reply is exactly `REFUSAL`, return it with `refused: true`, `grounded: false` and no citations.
- Otherwise `refused: false`.
- `answerJSON(question)` returns `JSON.stringify` of `{ answer, refused, sources }`, where `sources` lists the **valid citations** in order as `{ n, id, text }`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
