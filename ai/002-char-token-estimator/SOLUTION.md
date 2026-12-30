# 002 · Token Estimator and Budget Checker: Solution and analysis

## Why interviewers ask this

- **Every LLM feature has a budget.** A request fails if prompt plus reply is bigger than the model's context window, and the bill is calculated from input, cached input and output tokens. Engineers who can't reason about these numbers ship features that fail on long inputs or cost far more than expected.
- **Estimation is a real production need.** Exact tokenizers are not always available: in a browser, at the edge, for a provider that only offers a counting API, or when you have to decide quickly whether to even try. A cheap estimate with a safety margin is a common first gate, followed by the exact count from the API response.
- **It is a small LLD problem with real edge cases:** Unicode, rounding, floating point, a config table, an injected dependency and clear error types.

**What they expect from a 2-year AI engineer:** know the rough rules (about 4 characters or 0.75 words per token for English), know that they break for other languages, keep room for the output, and know how cached-input pricing works. Saying "I'd use the provider's tokenizer or the `usage` field for the real number, and this estimate only as a guard" is the mature answer.

## The key idea

Tokens are not characters or words. English averages roughly 4 characters per token, but Hindi, Chinese and emoji use far more tokens per character, because tokenizers are trained mostly on English text (see 001). So the estimate needs a weight per **kind** of character, and you should take the **larger** of two independent estimates.

```
"hello world"   chars: 11 × 0.25 = 2.75 → 3    words: 2 × 1.3 = 2.6 → 3    max = 3
"你好世界"        chars: 4 × 1    = 4            words: 1 × 1.3 = 1.3 → 2    max = 4
"नमस्ते"           chars: 6 × 0.5  = 3            words: 2                    max = 3
```

The context window holds **both** the prompt and the reply:

```
|<------------------- contextWindow ------------------->|
|  prompt (estimate × (1 + margin))  |  maxOutputTokens  | remaining |
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | char and word heuristics | Walk code points; weight by script; take the max so you err on the safe side. |
| L2 | context-window check | Inject the estimator; add a safety margin; report *why* it doesn't fit. |
| L3 | pricing | Cached tokens are a subset of input; worst case assumes the full output budget. |

**Why inject the estimator?** The checker should not care how tokens are counted. In tests you pass `t => t.length` to make numbers obvious. In production you pass a real tokenizer for models you have one for, and the heuristic for the others. This is the dependency-inversion idea in one line.

**Why a `reason` field?** "Doesn't fit" leads to different actions. `context` means trim the prompt or pick a bigger model. `output-limit` means the model can't produce that many tokens no matter how short the prompt is, so you need to split the task or lower `max_tokens`.

**Why worst-case cost?** You don't know the reply length in advance, so the safe upper bound is `maxOutputTokens`. Gateways use this to reserve budget before a call and then reconcile with the real `usage` numbers afterwards.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
function weight(ch: string): number {
  if (ch.codePointAt(0)! <= 0x7f) return 0.25;
  if (CJK.test(ch) || PICTO.test(ch)) return 1;
  return 0.5;
}

export function estimateTokens(text: string, method: EstimateMethod = 'max'): number {
  let byChars = 0;
  for (const ch of text) byChars += weight(ch); // code points, so 👋 counts once
  const chars = Math.ceil(byChars);
  const words = Math.ceil(countWords(text) * 1.3);
  return method === 'chars' ? chars : method === 'words' ? words : Math.max(chars, words);
}

promptTokens(prompt: string): number {
  // 50 * 1.1 is 55.000000000000007; without the epsilon, ceil gives 56.
  return Math.ceil(this.estimate(prompt) * (1 + this.margin) - 1e-9);
}

cost(model: string, usage: Usage): CostBreakdown {
  const cached = usage.cachedInputTokens ?? 0;
  const input = ((usage.inputTokens - cached) * m.inputPer1M) / 1e6;
  const cachedInput = (cached * (m.cachedInputPer1M ?? m.inputPer1M)) / 1e6;
  const output = (usage.outputTokens * m.outputPer1M) / 1e6;
  return { input, cachedInput, output, total: input + cachedInput + output };
}
```

## Complexity

- `estimateTokens`: O(n) over the code points, O(1) extra space (the word regex allocates a match array, which is O(words)).
- `check`, `maxPromptTokens`, `cost`: O(1) plus the estimator's cost.
- `cheapestFitting`: O(models × estimator cost). If the estimator is expensive, cache `promptTokens(prompt)` once instead of calling it per model.

## Common mistakes

1. Using `text.length`. JavaScript strings are UTF-16, so `'👋'.length` is 2. Use `for...of` or `Array.from` to walk code points.
2. Forgetting the output tokens. A 7,900-token prompt "fits" an 8k window only until the model tries to answer.
3. Rounding down. `Math.round` or `Math.floor` under-estimates; always round up for budgets.
4. Floating-point drift in `ceil(x * 1.1)`. `50 * 1.1` is not exactly `55`, so a naive `ceil` adds a phantom token. Subtract a tiny epsilon, or work in integers (for example, percentages as integers).
5. Charging cached tokens twice: adding `cachedInputTokens` on top of `inputTokens` instead of treating it as a part of it.
6. Assuming every model has a cached price, which leads to `NaN` costs. Fall back to the normal input price.
7. Using one ratio for every language. A "4 characters per token" rule under-counts Hindi or Japanese text by a large factor and overflows the window.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| empty and whitespace-only text | No off-by-one from `split(' ')` producing empty strings. |
| chars method rounding | 4 chars per token, rounded up. |
| words method | Whitespace of any kind separates words. |
| max is the default | The safer estimate wins. |
| language aware | CJK, emoji and Devanagari get their own weights; emoji counted by code point. |
| reports fit and remaining | Exact boundary: `total === contextWindow` fits, one more doesn't. |
| safety margin | Injection works, and the floating-point trap is handled. |
| output limit | A separate failure reason from context overflow. |
| errors | Unknown model, bad output size and bad margin fail with clear types. |
| cost / cached tokens | Per-million pricing; cached is a subset at its own rate; fallback without a cached price. |
| impossible usage | Cached greater than input is rejected. |
| cheapestFitting | Skips models that don't fit and returns `null` when none do. |

## How to test

```bash
cd practice/ai
npm test -- 002
npx vitest 002                  # watch mode
npx vitest run 002 -t "L2"      # one level
npm run test:solution -- 002
```

## Follow-up questions to expect

- **"How accurate is this estimate?"** It's a rough guard. For English prose it's usually in the right range; for code, JSON, numbers and non-Latin scripts it can be off a lot. Measure it against the real tokenizer on your own traffic and set the margin from that error, rather than guessing.
- **"Where do you get the real count?"** From the provider's tokenizer library or token-counting endpoint before the call, and from the `usage` object in the response after the call. Log the real usage; never bill users from an estimate.
- **"The prompt doesn't fit. What now?"** In order of preference: trim or summarise old history, retrieve fewer or shorter chunks, compress tool outputs, or route to a model with a bigger window. Decide this per feature, not with one global rule.
- **"How would you enforce a monthly budget per customer?"** Reserve the worst-case cost before the call, then reconcile with the actual usage. Keep counters in a shared store such as Redis so every server instance sees the same total. Reject or downgrade the model when the reservation would cross the limit.
- **"Why are output tokens more expensive?"** They're generated one at a time, while input tokens are processed in parallel. That's also why capping `max_tokens` is one of the cheapest cost controls you have.
- **"How does prompt caching change your design?"** Put stable content (system prompt, tool definitions, long documents) first and variable content last, so the cached prefix is reused. Then cached input tokens are billed at a discount.
