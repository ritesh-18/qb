# 086 · Grounding Checker: Solution and analysis

## Why interviewers ask this

- **Hallucination is the top complaint about LLM products.** In RAG the question is narrower and checkable: is each claim in the answer backed by the retrieved text? Teams run checks like this as a guardrail before showing an answer, and as an offline metric in evaluations.
- **It tests whether you know cheap checks from expensive ones.** An LLM judge or an NLI model (natural language inference, a model that decides whether one text supports another) is more accurate, but it costs a call and adds latency. Word overlap plus number and name checks is fast and deterministic, and it catches a useful class of errors: wrong figures and invented people, companies and places.
- **The interesting part is knowing the limits.** "Revenue did not grow" and "Revenue grew" have almost the same words. A good candidate says what this checker misses, not just what it catches.

**What they expect from a 2-year AI engineer:** a sound per-sentence score with a sensible unit of comparison (L1), the insight that numbers need their own exact check (L2), a reasonable heuristic for names with known failure cases (L3), and a clear plan for what to do when a check fails.

## The key idea

Check each answer sentence against each source **sentence**, and treat numbers and names as hard facts that must appear somewhere in the sources.

```
answer sentence: "The refund window is 45 days."
content words:   refund window 45 days          → best source sentence has refund, window, days → 3/4 = 0.75
numbers:         45  → not in sources {2015, 1200, 30, 5}      → UNSUPPORTED
verdict:         not supported, even though the overlap is high
```

Numbers matter because a wrong number changes the meaning completely while changing only one word, so overlap scores barely notice it.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Overlap score | Compare with source *sentences*, take the maximum. Content words only. Mean for the overall score. |
| L2 | Numbers | Normalise (`1,200` = `1200` = value 1200). Any unsupported number makes the sentence unsupported. |
| L3 | Entities | Runs of capitalised words, with rules for sentence starts and stopwords. Whole-phrase, case-insensitive matching. |

### Why compare with sentences, not whole documents
If you compare with a whole document, a long document contains almost every common word, so every sentence looks supported. The test "compares with single source sentences" shows this: each word of "Acme employees processed refunds" appears somewhere, but no single sentence says it.

### Why numbers are compared by value
The model often reformats numbers: `1,200` becomes `1200`, `3.50` becomes `3.5`. Comparing raw strings gives false alarms. Comparing values fixes that. It still won't match `1.2k` or "twelve hundred", which is a known gap.

### Why the entity rules look the way they do
English capitalises the first word of every sentence, so "Refunds are fast." would flag "Refunds" as a name. Skipping single capitalised words at a sentence start removes most of those false alarms, at the cost of missing a sentence that starts with a one-word name ("Google acquired..."). A real system would use a named-entity recogniser (NER) model instead.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
export function sentenceSupport(sentence: string, sources: string[]): number {
  const words = contentWords(sentence);
  if (words.length === 0) return 1;
  let best = 0;
  for (const src of sources) {
    for (const chunk of splitSentences(src)) {
      const have = new Set(contentWords(chunk));
      best = Math.max(best, words.filter((w) => have.has(w)).length / words.length);
    }
  }
  return best;
}

// in checkGrounding, per sentence:
const unsupportedNumbers = [...new Set(extractNumbers(text).filter((n) => !sourceValues.has(n.value)).map((n) => n.raw))];
const unsupportedEntities = entitiesOfSentence(text).filter((e) => !mentions(sources, e));
const supported = score >= threshold && unsupportedNumbers.length === 0 && unsupportedEntities.length === 0;
```

`mentions` builds a regular expression with the phrase escaped and non-alphanumeric boundaries, so "Pun" does not match inside "Pune".

## Complexity

With `A` answer sentences, `S` source sentences and `w` words per sentence:

- Overlap: O(A × S × w). Source sentences are re-split per answer sentence here for clarity. In production, split and build the word sets once per source and reuse them.
- Numbers: O(total length) to extract, with O(1) set lookups.
- Entities: O(answer length) to extract, plus one regex scan of the sources per entity.

## Common mistakes

1. Comparing against the concatenation of all sources, which makes almost everything look supported.
2. Counting stopwords, so "it is the" style overlap inflates every score.
3. Splitting sentences on every `.`, which breaks `3.5` into two sentences and two numbers.
4. Comparing numbers as strings, so `1,200` vs `1200` raises a false alarm.
5. Treating every capitalised word as a name, so every sentence start is "hallucinated".
6. Substring matching for names, so "Pun" is found inside "Pune" and "Ann" inside "Annual".
7. Believing a high overlap score proves the answer is correct. Negation, swapped subjects ("A acquired B" vs "B acquired A") and wrong units all pass word overlap.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sentence split keeps decimals | The split rule is exact. |
| content words: stopwords, case, unique, numbers kept whole | Scoring uses the right units. |
| full and partial support scores | The ratio is computed correctly. |
| per-sentence, not whole-document | The key L1 design decision. |
| no content words, no sources | Edge cases. |
| checkGrounding mean, per-sentence flags, threshold option | The report shape and rules. |
| empty answer | Edge case. |
| extractNumbers formats and exclusions | Commas, decimals, percents; `v2` and `5th` skipped. |
| value matching (1200 vs 1,200) | No false alarm from reformatting. |
| wrong number with high overlap | The main L2 point. |
| unique unsupported numbers | Report aggregation. |
| entity extraction rules | Multi-word names, leading "The", `I`, sentence-start words. |
| invented person flagged | The main L3 point. |
| case-insensitive, whole-word | No false matches inside longer words. |
| fully supported answer | No false positives on a good answer. |

## How to test

```bash
cd practice/ai
npm test -- 086
npx vitest 086                  # watch mode
npx vitest run 086 -t "L2"      # one level
npm run test:solution -- 086
```

## Follow-up questions to expect

- **"What do you do when an answer fails the check?"** Depends on risk. Options: regenerate with a stricter prompt ("only use numbers that appear in the context"), remove the unsupported sentences, show the answer with a warning and the sources, or refuse. For finance, health or legal answers, prefer refusing or removing over showing.
- **"How would you make it more accurate?"** Use an NLI model or an LLM judge per sentence, asking "does this source sentence support this claim?". Use the cheap checks here as a first filter, and send only borderline sentences to the expensive check.
- **"What does word overlap miss?"** Negation, paraphrase (the right meaning with different words scores low), swapped roles, wrong units and dates in other formats. Mention embeddings for paraphrase and NLI for negation.
- **"How would you use this offline?"** As a metric on an evaluation set: the share of grounded answers and the share of sentences with unsupported numbers, tracked per release. Frameworks like Ragas call a similar metric "faithfulness".
- **"Should the model cite sources instead?"** Yes, ask for citations per sentence, then check each sentence against the source it cites instead of all sources. That's stricter and gives users a link to verify.
