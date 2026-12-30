# 14 · RAG retriever

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the retrieval half of an internal "Ask HR" chatbot for a Bengaluru software company. Policy documents are split into overlapping chunks, each chunk is embedded, and the vectors are kept in an in-memory store. At question time the query is embedded, the most similar chunks are found by cosine similarity (optionally filtered by metadata such as `dept`), and they're formatted as cited context for the LLM. The embedder in this repo is a deterministic hashing stand-in, so no network is needed.

Quick tour of `src/`:

- `types.ts`: documents, chunks, hits, options.
- `chunker.ts`: `chunkText` (overlapping windows) and `chunkDocument`.
- `vectors.ts`: `dot`, `norm`, `cosineSimilarity`.
- `embedding.ts`: `HashEmbedder` (mock model) and `embedAll` (embeds many texts with limited concurrency).
- `store.ts`: `VectorStore` (upsert, remove, brute-force search) and `matchesFilter`.
- `retriever.ts`: `Retriever`: `index`, `retrieve`, `buildContext`.

## Your job
1. Run `npm test -- 14`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 14` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Several tests in `tests/` fail. Start there.

### From customers and support

> **Ticket HRBOT-52 (HR business partner):** "When employees pick 'HR policies only' in the chatbot, it often answers 'I couldn't find anything relevant', or gives one source when it normally gives three. Without the filter it answers fine. Filtering for IT is even worse: it almost never finds anything."

> **Ticket HRBOT-61 (finance team):** "We replaced the long travel reimbursement policy with a two-line version that says 'use the Zoho expense app'. The bot still tells people that 'claims older than 90 days are rejected', a rule we deleted. Re-uploading the document didn't help."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 14                # visible tests against src/
npx vitest 14                 # watch mode
npm run check -- 14           # visible tests + hidden-style checks
npm run test:solution -- 14   # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/14-rag-retriever/SOLUTION.md). It contains spoilers.
