# 016 · End-to-end RAG Pipeline: Solution and analysis

## Why interviewers ask this

- **RAG is the most common LLM architecture in production.** Customer support bots, internal knowledge assistants, documentation search (for example Notion AI, Glean, Perplexity-style answer engines) all follow "retrieve, then generate". An AI engineer is expected to build this loop and explain every step.
- **The interesting part isn't the LLM call.** It's everything around it: what goes into the prompt, how the model is told to cite, how you check those citations, and what happens when retrieval finds nothing. A naive pipeline happily sends irrelevant chunks to the model and returns a confident, made-up answer.
- **Injected dependencies show you can test LLM code.** Interviewers like seeing the retriever and LLM as plain functions, because that's how you write fast, deterministic unit tests and swap providers later.

**What they expect from a 2-year AI engineer:** a clean pipeline with a well-defined prompt (L1), citations you can map back to sources and validate (L2), and the judgement to refuse rather than guess when retrieval is weak (L3).

## The key idea

```
question ──► retriever(q, k) ──► dedupe ──► minScore filter ──► chunks[1..n]
                                                     │
                                       none left? ───┴──► REFUSAL (no LLM call)
                                                     │
                                  buildPrompt(q, chunks) ──► llm ──► answer text
                                                                       │
                                     parse [n] ──► map n → chunks[n-1].id ──► valid / invalid
                                                                       │
                                     grounded = ≥1 valid && 0 invalid
```

Numbering the sources `[1] … [n]` in the prompt is what makes citations checkable. The model writes `[2]`, and you know exactly which chunk it means, because **you** assigned the numbers. Never ask the model to cite your internal chunk ids. They're long, and models copy them wrongly.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Retrieve, prompt, generate | A fixed, testable prompt format. Dedupe chunks so one source never gets two numbers. |
| L2 | Citations | Parse `[n]` and `[n, m]`, map to chunk ids, keep the invalid ones as a signal. |
| L3 | Refusal + JSON | Refuse before the LLM call when retrieval is weak. Return a structured result for the UI. |

**Why refuse before calling the LLM?** If every chunk is irrelevant, the model either refuses anyway (a wasted call) or, worse, answers from its training data and cites nothing, or cites unrelated sources. A score threshold is a cheap, predictable guard. The catch: the right threshold depends on the retriever and the embedding model, and cosine scores aren't comparable across models. Tune it on real queries and re-tune when you change models.

**Why keep invalid citations instead of dropping them?** An answer that cites `[7]` when there were 3 sources shows the model is making things up. That's useful for monitoring (log the rate) and for the UI (hide the answer, or show a warning). Silently dropping the marker hides the problem.

**Why the exact refusal sentence?** Giving the model one fixed sentence makes refusals easy to detect in code. Without it, you'd need fuzzy matching for "I'm not sure", "The sources don't say", and many other phrasings. In production you might use structured output (a JSON field `refused: true`) instead.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

```ts
async answer(question: string): Promise<RagAnswer> {
  const q = question.trim();
  if (!q) throw new Error('question must not be empty');

  const retrieved = await this.retriever(q, this.k);
  const seen = new Set<string>();
  const chunks = retrieved
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .filter((c) => c.score >= this.minScore)
    .slice(0, this.k);

  if (chunks.length === 0) {
    return { answer: REFUSAL, chunks: [], citations: [], invalidCitations: [], grounded: false, refused: true };
  }

  const answer = (await this.llm(buildPrompt(q, chunks))).trim();
  if (answer === REFUSAL) return { answer, chunks, citations: [], invalidCitations: [], grounded: false, refused: true };
  const { citations, invalidCitations } = parseCitations(answer, chunks);
  return { answer, chunks, citations, invalidCitations,
           grounded: citations.length > 0 && invalidCitations.length === 0, refused: false };
}
```

Citation parsing handles both `[1][2]` and `[1, 2]`:

```ts
for (const m of answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
  for (const part of m[1]!.split(',')) {
    const n = Number(part.trim());
    if (seen.has(n)) continue;
    seen.add(n);
    const chunk = chunks[n - 1];
    if (n >= 1 && chunk) citations.push({ n, chunkId: chunk.id });
    else invalid.push(n);
  }
}
```

## Complexity

Let `k` be the number of chunks and `A` the answer length.

- **Pipeline:** one retriever call and at most one LLM call. Latency is dominated by the LLM.
- **Prompt building:** O(total chunk text).
- **Citation parsing:** O(A).
- **Token cost:** grows with `k` × chunk size. Doubling `k` roughly doubles the input tokens of every request.

## Common mistakes

1. Asking the model to cite raw chunk ids or URLs instead of short numbers you control.
2. Not deduping chunks, so the same text appears as `[1]` and `[3]` and wastes tokens.
3. Always calling the LLM, even when retrieval returned nothing useful, which invites hallucinated answers.
4. Ignoring invalid citation numbers instead of surfacing them.
5. Off-by-one errors: `[1]` is `chunks[0]`. `[0]` is invalid.
6. Building the prompt with ad-hoc string concatenation in several places, so the format the tests (and your evaluations) rely on drifts.
7. Treating "has a citation" as "is correct". A valid number only proves the chunk exists, not that it supports the sentence. That check is question 017.
8. Putting the user's question inside the instructions without separation, which makes prompt injection easier. Keep instructions, sources and the question in clearly labelled sections.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| exact prompt format | The prompt is a contract that evaluations and caching rely on. |
| retrieves k, prompts, trims | The full L1 flow, with the trimmed question passed on. |
| default k = 4 | Defaults are applied. |
| duplicate chunk ids | Each source gets one number. |
| empty question | Validation before any expensive call. |
| bad k | Constructor validation. |
| parseCitations order and dedupe | `[2]` before `[1]` keeps that order, and repeats count once. |
| grouped `[1, 3]` | Common model output format. |
| invalid numbers | `0` and out-of-range numbers are reported, not dropped. |
| grounded rules | Only valid, and at least one, counts as grounded. The `[3]` case checks numbering is against the prompt's chunks, not all retrieved ones. |
| minScore filtering | Weak chunks never reach the prompt. |
| refusal with no LLM call | Cost and hallucination guard. |
| empty retrieval | Same guard. |
| model's own refusal | Detected exactly. |
| answerJSON | The structured result the UI needs, with only cited sources. |

## How to test

```bash
cd practice/ai
npm test -- 016
npx vitest 016                  # watch mode
npx vitest run 016 -t "L2"      # one level
npm run test:solution -- 016
```

## Follow-up questions to expect

- **"How do you evaluate a RAG system?"** Separately for each stage. Retrieval: recall@k and MRR on labelled question-to-chunk pairs (question 049). Generation: faithfulness (are claims supported by the cited chunks?), answer relevance, and citation accuracy, using an LLM judge (question 050) checked against human labels.
- **"How would you stream the answer?"** Stream tokens to the user as they arrive, but parse and validate citations on the full text at the end (or incrementally per sentence). The UI can render `[n]` as links once the sentence is complete.
- **"What if the question needs information from many documents?"** Increase k, use a reranker to keep only the best chunks (question 015), or break the question into sub-questions and retrieve for each (question 018).
- **"How do you stop prompt injection from retrieved documents?"** Treat chunk text as data: put it in a clearly delimited section, tell the model to ignore instructions inside sources, strip or escape suspicious markup, and never give the model tools with side effects based only on retrieved content.
- **"Where would you add caching?"** Cache embeddings of documents, and optionally cache full answers keyed by the normalised question plus the ids and versions of the retrieved chunks, so an updated document invalidates the cached answer (question 042).
- **"Why not put the whole knowledge base in a long-context model?"** Cost and latency grow with every token on every request, quality can drop for facts buried in the middle of a long prompt, and you lose the ability to cite and to update documents independently. Long context is useful for a few large documents, not a whole company wiki.
