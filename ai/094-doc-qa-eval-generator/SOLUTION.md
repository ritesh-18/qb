# 094 · Synthetic Eval Set Generator: Solution and analysis

## Why interviewers ask this

- **Evals are the job.** The difference between a demo and a product is knowing whether a change to the prompt, chunk size or retriever made things better or worse. That needs a test set. Real user questions are best but you rarely have them at launch, so teams generate questions from their own documents. Tools such as Ragas and LlamaIndex ship test-set generators built on the same idea.
- **It tests healthy distrust of LLM output.** The model will return prose instead of JSON, wrap JSON in code fences, invent facts that aren't in the passage, repeat itself, and write "questions" that give away the answer. Every one of those has to be caught by code.
- **It tests data thinking.** An eval set where 80% of the questions come from one long document, or where every question is a trivial lookup, gives you a misleading score. Balancing is a small step that shows you think about what the number means.

**What's expected from a 2-year AI engineer:** robust parsing that never crashes the batch (L1), a clear, ordered set of cheap quality filters (L2), and a balanced final set with stats you can show your team (L3). You should be able to explain the limits: synthetic questions are easier and cleaner than real ones, so treat them as a starting point.

## The key idea

It's a funnel. Each stage is cheap, deterministic and testable, except the one LLM call:

```
chunks ──▶ LLM: "Write 3 QA pairs as JSON" ──▶ parse (skip junk) ──▶ filter ──▶ dedupe ──▶ balance ──▶ eval set
  20                                          ~60 pairs          ~45       ~38        ≤ perDoc each
```

Two ideas carry most of the value:

1. **Grounding check.** Every answer must come from its own chunk. A cheap proxy: what fraction of the answer's words appear in the chunk? An answer like "a gift card voucher" for a passage that says "original payment method" is a hallucination, and a hallucinated gold answer is worse than no test at all.
2. **Order the filters from cheapest to most expensive.** Format checks first, then the word-overlap check, and the near-duplicate scan (which compares against every kept pair) last.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Prompt, parse, generate | Strip code fences; `null` means "unusable reply"; skip bad items; never let one chunk crash the batch. |
| L2 | Quality filter and dedupe | Ordered reasons, the first match wins; whole-word checks; Jaccard similarity for near duplicates. |
| L3 | Balance and stats | Cap per document; round-robin across difficulty so each doc gets a mix. |

**Why record failures instead of throwing?** Generating an eval set means hundreds of LLM calls. One rate-limit error or one chatty reply shouldn't throw away the other 199 results. Return what worked plus a list of what didn't, so you can retry just those chunks.

**Why give every rejection a reason?** You will tune these thresholds. If 40% of pairs are rejected as `ungrounded`, you look at the prompt. If 40% are `duplicate`, you ask for fewer pairs per chunk. Reasons turn a filter into a diagnostic.

**Why whole words in the leak check?** A plain substring test says "art" leaks in "When does the process start?". Padding both sides with spaces and searching for `` ` ${answer} ` `` fixes that.

**Why round-robin instead of "equal thirds"?** Real data is lopsided. A document may have six easy questions and one hard one. Round-robin takes as much variety as exists, then fills the rest from whatever is left, and never leaves slots empty when pairs are available.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Parsing a reply:

```ts
function stripFences(raw: string): string {
  const m = raw.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1]! : raw.trim();
}

export function parsePairs(raw: string, chunk: Chunk): QAPair[] | null {
  let data: unknown;
  try { data = JSON.parse(stripFences(raw)); } catch { return null; }
  if (!Array.isArray(data)) return null;
  // ...skip items without non-empty string question/answer, default difficulty to 'medium'
}
```

The ordered filter:

```ts
const reasonFor = (p: QAPair): RejectReason | null => {
  if (!p.question.trim().endsWith('?')) return 'not-a-question';
  if (wordsOf(p.question).length < minQuestionWords) return 'too-short';
  const answer = normalizeQuestion(p.answer);
  if (!answer) return 'empty-answer';
  if (` ${normalizeQuestion(p.question)} `.includes(` ${answer} `)) return 'answer-in-question';
  const source = chunkWords.get(p.chunkId);
  const aw = answer.split(' ');
  const grounded = source ? aw.filter((w) => source.has(w)).length / aw.length : 0;
  if (grounded < minGrounding) return 'ungrounded';
  if (kept.some((k) => jaccard(k.question, p.question) >= dupThreshold)) return 'duplicate';
  return null;
};
```

Balancing within one document:

```ts
while (taken < perDoc && DIFFICULTIES.some((d) => buckets[d].length > 0)) {
  for (const d of DIFFICULTIES) {
    if (taken >= perDoc) break;
    const next = buckets[d].shift();
    if (next) { out.push(next); taken++; }
  }
}
```

## Complexity

Let `P` be the number of generated pairs, `K` the number kept, and `w` the words per question.

- **generateQA:** one LLM call per chunk; everything else is linear in the reply size. The LLM calls dominate wall time and cost.
- **filterPairs:** O(P × w) for the format and grounding checks (chunk word sets are built once), plus O(P × K × w) for the duplicate scan. Fine for thousands of pairs. For hundreds of thousands, use MinHash with locality-sensitive hashing, or embeddings with a nearest-neighbour index.
- **balance and stats:** O(P).

## Common mistakes

1. **`JSON.parse` without a try/catch,** so one chatty reply ("Sure! Here are...") crashes the whole batch.
2. **Not handling code fences.** Many models wrap JSON in ```` ```json ```` even when told not to. (Structured-output modes help, but your parser should still cope.)
3. **Trusting the generated answer.** Without a grounding check, hallucinated "gold" answers make a good system look wrong.
4. **Deduping only exact strings.** "How long do refunds take?" and "How long do the refunds take?" are the same test.
5. **Substring matching instead of whole words** in the leak check.
6. **One huge document dominating the set,** so the score mostly measures that document.
7. **Generating in parallel without a concurrency limit** and hitting rate limits. (Sequential is fine here; in production use a small pool.)

## The tests, and what they prove

| Test | Why |
| --- | --- |
| prompt contains count, passage and JSON | The LLM gets everything it needs. |
| parses reply and attaches ids, trims | The basic happy path, called with the exact prompt. |
| code fences, malformed items, bad difficulty | The parser is forgiving item by item. |
| caps at perChunk | A model that over-delivers doesn't skew the set. |
| prose reply, rejected call, non-array → failures | One bad chunk never stops the batch. |
| bad perChunk → `RangeError` | Input validation. |
| normalize and jaccard values | The building blocks are exact. |
| first matching reason, in order | The filter order is part of the contract. |
| exact and near duplicates, keep first | Dedupe works on meaning-ish, not just bytes. |
| grounding threshold and unknown chunk | The hallucination check is tunable and safe. |
| whole-word leak check | No false positives from substrings. |
| stats, round-robin, per-doc cap, doc order | Balancing does what the README says. |
| buildEvalSet end to end | The stages are wired in the right order. |

## How to test

```bash
cd practice/ai
npm test -- 094
npx vitest 094                  # watch mode
npx vitest run 094 -t "L2"      # one level
npm run test:solution -- 094
```

## Follow-up questions to expect

- **"Is word overlap good enough for grounding?"** It's a cheap first pass. It misses paraphrased answers and passes answers that reuse words but change the meaning. The next step is an LLM judge ("Is this answer fully supported by this passage? yes/no") run only on pairs that pass the cheap filters, or a natural-language-inference model.
- **"Synthetic questions are too easy. How do you fix that?"** Ask for specific question types (multi-hop across two chunks, comparison, "what's not covered"), rewrite questions to sound like real users (typos, vague wording), and mix in real user queries as soon as you have logs. Then track scores on the real slice separately.
- **"How would you assign difficulty without trusting the LLM?"** Use signals: easy if the answer appears verbatim in the chunk, hard if it needs two chunks or the question shares few words with the passage. Or calibrate: run your current system and label what it gets wrong as hard.
- **"How do you stop the generator and the system under test from sharing blind spots?"** Use a different model (or provider) to generate the questions than the one that answers them, and have a human review a sample of the set.
- **"How big should the set be?"** Big enough that the change you care about is larger than the noise. A few hundred well-filtered pairs is a common start; compare runs on the same set, and look at the failures, not just the score.
- **"How do you keep it fresh?"** Version the eval set with the document snapshot it came from. When documents change, regenerate for the changed chunks only (their ids tell you which).
