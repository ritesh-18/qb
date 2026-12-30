# 048 · ROUGE-L and BLEU: Solution and analysis

## Why interviewers ask this

- **They are the classic automatic metrics for generated text.** BLEU (Papineni et al., 2002) was built for machine translation, and ROUGE (Lin, 2004) for summarisation. Hugging Face `evaluate`, SacreBLEU and many eval dashboards still report them, so you will meet them in papers, vendor reports and legacy pipelines.
- **They test real algorithm skills:** longest common subsequence with dynamic programming, n-gram counting with clipping, logs and geometric means, and the subtle corpus-versus-sentence distinction.
- **They test judgment.** An interviewer wants to hear that these metrics reward word overlap, not meaning. "The movie was not good" and "The movie was good" overlap heavily. For LLM outputs, you'd usually pair them with semantic metrics or an LLM judge.

**What's expected from a 2-year AI engineer:** implement both exactly, explain clipping and the brevity penalty, know that corpus BLEU sums counts first, and explain when these metrics are and aren't a good fit.

## The key idea

**ROUGE-L** asks: what's the longest run of reference words that the candidate contains *in order* (gaps allowed)?

```
candidate: the cat    on     mat
reference: the cat sat on the mat
LCS = [the, cat, on, mat] = 4    P = 4/4, R = 4/6, F1 = 0.8
```

The LCS table: `dp[i][j]` is the LCS of the first `i` candidate tokens and the first `j` reference tokens.

```
dp[i][j] = dp[i-1][j-1] + 1            if a[i-1] == b[j-1]
         = max(dp[i-1][j], dp[i][j-1]) otherwise
```

Only the previous row is needed, so memory is O(|b|).

**BLEU** asks: what fraction of the candidate's n-grams appear in a reference, for n = 1..4, with two protections against gaming:

```
Clipping: candidate "the the the the the the the", reference "the cat is on the mat"
  'the' appears 7× in the candidate but at most 2× in the reference → match = 2, p1 = 2/7

Brevity penalty: candidate "the cat", reference "the cat sat on the mat"
  p1 = p2 = 1 (every n-gram matches!) but c = 2 < r = 6 → BP = exp(1 - 6/2) ≈ 0.135
```

Without clipping, repeating a common word scores perfectly. Without the brevity penalty, a one-word answer scores perfectly. BLEU has no recall term, so the brevity penalty plays that role.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | ROUGE-L | Rolling-row LCS DP; zero LCS means all zeros. |
| L2 | Sentence BLEU | Clip by max count in any single reference; closest reference length; geometric mean in log space. |
| L3 | Corpus BLEU, smoothing | Sum counts across sentences, then score once; add-one smoothing for n ≥ 2. |

**Corpus vs sentence.** BLEU was defined at the corpus level. Averaging sentence scores is different and usually lower, because one short sentence with no 3-gram match scores 0 and drags the average down. The test shows it: the sentence average is 0.5, while corpus BLEU is about 0.85 for the same two pairs. Always say which one you're reporting.

**Why smoothing.** For short sentences, having zero 4-gram matches is common, and then the geometric mean is 0 no matter how good the rest is. Add-one smoothing (in the style of Lin and Och, 2004) adds 1 to the numerator and denominator for n ≥ 2, so sentence-level scores become usable for ranking. Leaving unigrams unsmoothed keeps "no matching words at all" at 0.

**Log space.** `exp(mean(log p_n))` is the geometric mean. Computing it with logs avoids underflow for many small numbers and makes the "any zero means zero" rule explicit.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
export function lcsLength(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  let cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]!;
}

// clipping, per n
const maxRef = new Map<string, number>();
for (const r of refs) for (const [g, k] of ngramCounts(r, n)) maxRef.set(g, Math.max(maxRef.get(g) ?? 0, k));
let m = 0;
for (const [g, k] of cc) m += Math.min(k, maxRef.get(g) ?? 0);

// scoring (used for both sentence and corpus stats)
for (let i = 0; i < maxN; i++) {
  let m = s.matches[i]!, t = s.totals[i]!;
  if (smoothing === 'add1' && i > 0) { m += 1; t += 1; }
  if (m === 0 || t === 0) return 0;
  logSum += Math.log(m / t);
}
const bp = s.candLen > s.refLen ? 1 : Math.exp(1 - s.refLen / s.candLen);
return bp * Math.exp(logSum / maxN);
```

Keeping "collect statistics" separate from "score statistics" is what makes `corpusBleu` a few lines: sum the statistics, then call the same `score`.

## Complexity

- `lcsLength`/`rougeL`: O(c × r) time, O(r) memory.
- `bleu`: O(maxN × (c + R)) where R is the total reference length, using hash maps for n-gram counts.
- `corpusBleu`: the sum of the sentence costs.

## Common mistakes

1. Using longest common **substring** instead of subsequence for ROUGE-L.
2. Not clipping, or clipping by the sum of counts across references instead of the max in one reference.
3. Using the shortest or average reference length instead of the closest one for the brevity penalty.
4. Averaging sentence BLEU and calling it corpus BLEU.
5. Taking the arithmetic mean of `p_n` instead of the geometric mean.
6. Joining n-gram tokens with a space as the key when tokens might contain spaces. A separator that can't appear (here `\0`) is safer.
7. Comparing BLEU numbers computed with different tokenizers. This is why SacreBLEU exists: it fixes tokenization so scores are comparable.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tokenize | Lowercase, punctuation dropped, digits kept. |
| LCS subsequence cases | Gaps allowed, order matters, empty input. |
| ROUGE-L worked example; identical; unrelated; empty | The formula and the zero rule. |
| reversed words | Word order matters, which separates it from bag-of-words. |
| perfect BLEU = 1 | Sanity. |
| clipping (2/7); clip by best single reference | The anti-gaming rule. |
| brevity penalty `exp(-2)` | The anti-short-answer rule. |
| closest reference, ties to shorter | Exact `r` choice. |
| zero n-gram match; empty candidate | Unsmoothed zeros. |
| add1 smoothing value; unigrams not smoothed | L3 smoothing rule. |
| corpus BLEU exact value; differs from average | Sum then score. |
| corpus brevity penalty from total lengths | Corpus `c` and `r`. |
| invalid inputs | `RangeError`s. |

## How to test

```bash
cd practice/ai
npm test -- 048
npx vitest 048                  # watch mode
npx vitest run 048 -t "L2"      # one level
npm run test:solution -- 048
```

## Follow-up questions to expect

- **"Would you use BLEU to evaluate a chatbot?"** Mostly no. Many different answers are correct, and BLEU punishes valid paraphrases. Use it for constrained tasks with close references (translation, templated text) and use semantic similarity, task-specific checks or an LLM judge for open-ended answers.
- **"ROUGE-1, ROUGE-2 and ROUGE-L: what's the difference?"** ROUGE-1 and ROUGE-2 are unigram and bigram overlap recall (and F-scores). ROUGE-L uses the LCS, so it rewards keeping words in order without requiring them to be adjacent.
- **"How do you make ROUGE-L fast on long documents?"** LCS is quadratic. For long texts, compute it per sentence (ROUGE-Lsum, which splits summaries into sentences) or cap the length. Memory stays linear with the rolling rows.
- **"Why might two papers report different BLEU for the same output?"** Different tokenization, lowercasing, number of references, smoothing, or corpus vs sentence averaging. Report the exact configuration, ideally a SacreBLEU signature.
- **"How would you check that these metrics agree with people?"** Collect human ratings for a sample, compute the correlation (Spearman or Kendall) between the metric and the ratings, and only trust the metric where it correlates well.
