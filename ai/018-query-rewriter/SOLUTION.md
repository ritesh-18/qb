# 018 · Query Rewriting and Expansion: Solution and analysis

## Why interviewers ask this

- **Conversational RAG breaks without it.** In a chat, most follow-ups ("and the price?", "what about the second one?") make no sense on their own. If you embed them directly, retrieval returns noise and the model answers from the wrong context. Almost every chat-with-your-docs product rewrites the question first. LangChain calls it a "history-aware retriever", and LlamaIndex has a "condense question" chat engine.
- **Expansion and HyDE are standard recall tricks.** Multi-query retrieval (several phrasings, merged results) and HyDE (Gao et al., 2022, "Precise Zero-Shot Dense Retrieval without Relevance Labels") are common answers to "our retrieval misses relevant docs".
- **It tests reliability thinking.** Each technique adds an LLM call before retrieval. That call adds latency, costs money, and can fail. A strong candidate designs every step to degrade gracefully to "just search the original question".

**What they expect from a 2-year AI engineer:** a clean rewrite step with a well-defined prompt and safe fallback (L1), parsing messy LLM list output and merging parallel searches (L2), and knowing what HyDE is, why it helps, and when it hurts (L3).

## The key idea

All three techniques change **what you search with**, not how you search:

```
L1 rewrite:  history + "how much is it?"  ──LLM──►  "Pixel 9 price"          ──► search
L2 expand:   "Pixel 9 price"              ──LLM──►  ["Pixel 9 price",
                                                     "Pixel 9 cost",
                                                     "Google Pixel 9 MSRP"]   ──► search ×3 ──► merge (max)
L3 HyDE:     "pixel price?"               ──LLM──►  "The Pixel 9 costs $799 ..."
                                                     embed(question) ──► vector search ─┐
                                                     embed(passage)  ──► vector search ─┴► merge (max)
```

Every LLM step has the same fallback: **if it fails, use the original question**. Retrieval should never break because a helper call timed out.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Rewrite with history | Last N turns only. Skip the LLM when there's no history. Fall back on failure or empty output. |
| L2 | Multi-query | Original query always first. Normalised dedupe. Parallel searches with partial-failure tolerance. Merge by max score. |
| L3 | HyDE | Run the question embedding and the passage generation in parallel. Keep the question vector too. |

**Why skip the rewrite when there's no history?** The first message of a conversation is already standalone. Calling the LLM there adds latency and cost and can only make it worse (the model may "improve" a precise query into a vague one).

**Why keep the original query in expansion?** The user's exact words are often the best query, especially for names and codes. LLM variants add recall. They shouldn't replace the original.

**Why merge by max score and not by RRF here?** All lists come from the **same** search system, so their scores are on the same scale. Max says "this doc is as relevant as its best match to any phrasing". With different systems (BM25 and vectors), you'd use RRF from question 013.

**Why keep the question vector in HyDE?** The hypothetical passage can be wrong. If the model invents the wrong product, searching only with the passage retrieves the wrong documents. Searching with both and merging limits the damage. It also gives you a natural fallback when the LLM fails.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

```ts
async rewrite(history: Turn[], question: string): Promise<string> {
  const q = question.trim();
  if (!q) throw new Error('question must not be empty');
  if (history.length === 0) return q;
  try {
    const out = stripQuotes(await this.llm(buildRewritePrompt(history, q, this.maxHistory)));
    return out || q;
  } catch {
    return q;
  }
}
```

HyDE with parallel first steps:

```ts
const [qVec, hypo] = await Promise.all([
  embed(q),
  this.llm(buildHydePrompt(q)).then((s) => s.trim(), () => ''),   // a failure becomes ''
]);
const vectors = [qVec];
if (hypo) vectors.push(await embed(hypo));
const lists = await Promise.all(vectors.map((v) => vectorSearch(v, k)));
return { results: mergeMax(lists, k), usedHypothetical: vectors.length === 2 };
```

`multiSearch` uses `Promise.allSettled` so one failed search doesn't throw away the others.

## Complexity

Costs here are network calls, not CPU.

- **rewrite:** 0 or 1 LLM call.
- **multiSearch:** 1 LLM call + (n + 1) searches in parallel. Latency ≈ LLM + slowest search. Merge is O(R log R) for R results.
- **hydeSearch:** latency ≈ max(embed, LLM) + embed + vector search. The LLM call usually dominates, since it generates a whole passage.

## Common mistakes

1. Rewriting even when there's no history, adding latency for nothing.
2. Sending the whole chat history to the rewriter. Long histories cost tokens and distract the model. The last few turns are usually enough.
3. Letting a rewrite failure fail the whole request.
4. Trusting the LLM's list format. Models add numbering, bullets, quotes, blank lines and sometimes a preamble ("Here are 3 queries:").
5. Dropping the original query from the expansion.
6. Running the expanded searches one after another instead of in parallel.
7. Using `Promise.all` for the searches, so one failed shard throws away all results.
8. Using HyDE with only the hypothetical passage, so a confidently wrong passage drives retrieval.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| rewrite prompt format, last N turns | The prompt is exact and history is bounded. |
| calls LLM, cleans quotes and spaces | Output cleaning. |
| no history → no LLM call | Cost and latency optimisation. |
| LLM failure or empty → original | Graceful degradation. |
| empty question, bad maxHistory | Validation. |
| parseQueryList | Messy list output is handled; only one marker is removed. |
| expand: original first, dedupe, cap n | Normalised dedupe (`pixel   9 PRICE`) and the original is never duplicated. |
| expand fallback, bad n | Degradation and validation. |
| multiSearch merges by max | Correct merge and top-k across queries. |
| some searches fail, all fail, no search | Partial-failure behaviour. |
| HyDE prompt and embed calls | The right texts are embedded. |
| HyDE merge | Both vectors' results are merged by max. |
| HyDE fallback | LLM failure or empty passage still returns results. |
| missing dependencies | Clear error. |

## How to test

```bash
cd practice/ai
npm test -- 018
npx vitest 018                  # watch mode
npx vitest run 018 -t "L2"      # one level
npm run test:solution -- 018
```

## Follow-up questions to expect

- **"How do you keep the latency down?"** Use a small, fast model for rewriting (it's a simple task), stream nothing, set a tight timeout with fallback to the original question, and skip the rewrite when the question has no pronouns or references. Some teams cache rewrites per (last turns, question).
- **"When does HyDE hurt?"** When the model doesn't know the domain (internal company data, very recent events), the passage is confidently wrong and pulls retrieval towards wrong documents. It also adds a full generation step of latency. Measure it on your own evaluation set. Don't assume it helps.
- **"How do you know the rewrite is good?"** Offline: a set of conversations with labelled relevant documents, measuring recall@k with and without rewriting. Online: log the original and rewritten queries and review samples. Watch for rewrites that drop important constraints ("in 2023", "for enterprise").
- **"Multi-query vs a bigger k?"** A bigger k returns more neighbours of the **same** query vector. Multi-query searches **different** regions of the embedding space, so it finds documents that use different words. They solve different problems.
- **"How would you merge results from different retrievers (BM25 and vectors) across expanded queries?"** Use RRF over all the lists (question 013), because scores from different systems aren't comparable. Max score is only safe within one system.
