# 017 · Citation Verifier: Solution and analysis

## Why interviewers ask this

- **Models cite sources that don't support the claim.** This is one of the most common RAG failures: the answer says "[2]", source 2 exists, but it's about something else, or only half of the sentence is in it. Products that show citations (Perplexity, Bing Copilot, Google's AI Overviews, internal knowledge bots) need some way to catch this, and a cheap lexical check is the first line of defence.
- **It tests text processing with real edge cases.** Where does a sentence end when the citation comes after the full stop? What counts as a word in Hindi? What do you do with "It is" when stopwords leave nothing?
- **It tests whether you can design a metric and explain its limits.** A word-overlap score is fast and explainable, and it is also easy to fool. Interviewers want you to say both.

**What they expect from a 2-year AI engineer:** parse messy model output robustly (L1), define a simple, explainable support score (L2), and produce a report a product or evaluation pipeline can act on, with clear reasons (L3). You should also know when to upgrade to an NLI model or an LLM judge.

## The key idea

Work sentence by sentence. A citation is a claim: "this sentence is supported by source n". Check the claim:

```
"The Eiffel Tower was finished in 1889 [2]."
   content words: eiffel, tower, finished, 1889          (stopwords removed)
   source 2:      "The Eiffel Tower was completed in 1889."
   found:         eiffel ✓  tower ✓  finished ✗  1889 ✓   → 3/4 = 0.75 ≥ 0.5 → supported
```

The score is **asymmetric** on purpose: it asks "how much of the *sentence* is in the source?", not "how much of the source is in the sentence?". Sources are long. A one-line sentence should only need its own words covered.

The sentence splitter has to handle markers on both sides of the full stop:

```
"France [1]. It ..."    → split after "."            → "France [1]."      + "It ..."
"France. [1] It ..."    → don't split before "[1]";
                          split after "[1]"          → "France. [1]"      + "It ..."
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Parse sentences and markers | A lookbehind that allows trailing markers, and a negative lookahead for `[`. Clean text for scoring. |
| L2 | Existence + overlap | Unique content words, asymmetric overlap, best of the cited sources. |
| L3 | Report | One reason per failure, with an explicit rule for uncited sentences, and a rate defined even for empty input. |

**Why "best of the cited sources" and not "all of them"?** Models often cite two sources where one is the real support and the other is related background. Requiring all of them to match would flag good answers. The stricter alternative (each part of the sentence supported by some source) needs claim splitting, which is a good follow-up topic.

**Why separate reasons?** They lead to different fixes. `missing-source` means the model invented a number: fix the prompt or reject the answer. `low-overlap` may be a paraphrase, so a smarter checker might accept it. `no-citation` may be fine for a greeting or a summary sentence, which is why `requireCitation` is an option.

**Why is the empty rate 1?** "No claims, no unsupported claims." Returning 0 would make an empty or chatty answer look like a total failure on a dashboard. Either choice is defensible; what matters is defining it and testing it.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

```ts
export function splitSentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?](?:\s*\[\d+(?:\s*,\s*\d+)*\])*)\s+(?!\[)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function overlapScore(sentence: string, source: string): number {
  const s = contentWords(sentence);
  if (s.length === 0) return 0;
  const src = new Set(contentWords(source));
  return s.filter((w) => src.has(w)).length / s.length;
}
```

Choosing the reason in `report`:

```ts
const reason =
  s.citations.length === 0 ? 'no-citation'
  : s.bestSourceId === null ? 'missing-source'
  : 'low-overlap';
```

JavaScript supports variable-length lookbehind (`(?<=...)`), which many other regex engines don't. In a language without it you'd scan the text manually.

## Complexity

Let `A` be the answer length, `S` the number of sentences, `c` citations per sentence, and `L` the source length.

- **parseCitations:** O(A).
- **verifyCitations:** O(S × c × L) because each cited source is tokenised per sentence. Cache `contentWords(source)` per source id to make it O(A + total source length).
- **report:** O(S) on top of verify.

## Common mistakes

1. Splitting on `". "` only, which breaks on `"France. [1] It"` and on `!` or `?`.
2. Leaving the `[1]` markers in the sentence text, so `1` becomes a "content word" that may or may not match.
3. Counting repeated words, so "tower tower tower" inflates the score.
4. Dividing by the source's word count instead of the sentence's, which makes every short sentence look unsupported against a long source.
5. Treating "the cited id exists" as "the sentence is supported".
6. Off-by-one or type confusion between citation numbers and array positions.
7. Forgetting the zero-content-words case (`"It is."`), which divides by zero.
8. Splitting words with `\w`, which drops every non-ASCII letter.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| split on . ! ? | Basic sentence boundaries. |
| marker after the full stop | The tricky boundary case. |
| citations per sentence, markers stripped | Parsing and text cleaning. |
| grouped, repeated, uncited | `[1, 2] [2]` gives `[1, 2]`. Sentences without markers still appear. |
| empty answer | Edge case. |
| contentWords | Stopwords, lowercasing, uniqueness. |
| overlapScore values | 1.0, 0.75 (a paraphrased word), 0 for no content words. |
| supported flags for the sample answer | The full L2 check. |
| missing ids | Invented citation numbers are reported. |
| best of several sources | The max is used, not the first or an average. |
| threshold option and validation | Configurable and checked. |
| unsupported list with reasons | Each of the three reasons, in order. |
| requireCitation on/off | Uncited sentences are counted only when required. |
| partial overlap 0.4, inclusive threshold | Scores are reported, and `>=` is used. |
| fully supported, empty | Rate edge cases. |

## How to test

```bash
cd practice/ai
npm test -- 017
npx vitest 017                  # watch mode
npx vitest run 017 -t "L2"      # one level
npm run test:solution -- 017
```

## Follow-up questions to expect

- **"Word overlap is easy to fool. What would you use in production?"** Use it as a fast first filter. Then send the doubtful sentences to an NLI (natural language inference) model that classifies "source entails sentence", or to an LLM judge with a strict rubric. Measure all of them against a few hundred human-labelled examples before trusting the numbers.
- **"What fools this checker?"** Negation ("Paris is *not* the capital" scores 1.0 against a source saying it is), numbers that differ slightly, and correct paraphrases with different words ("finished" vs "completed"). Stemming or synonyms help with the last. Nothing lexical fixes negation.
- **"What do you do with an unsupported sentence?"** Depends on the product: remove it, mark it with a warning, regenerate the answer with feedback, or block the whole answer above some failure rate. Log the rate per prompt version so you can see regressions.
- **"How does this fit into evaluation?"** Run it over an evaluation set after every prompt or model change and track `supportRate` and the `missing-source` count. A jump in invented citation numbers is an early sign that a new model follows the citation format less reliably.
- **"How do you handle abbreviations like 'e.g.' or 'U.S.'?"** This splitter will break them. Use `Intl.Segmenter` with `granularity: 'sentence'`, which knows common abbreviations, or a library splitter, and still handle the citation markers yourself.
