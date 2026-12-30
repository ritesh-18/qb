# 046 · Prompt Caching Planner: Solution and analysis

## Why interviewers ask this

- **Prompt caching is one of the cheapest wins in production LLM apps.** Chatbots, agents and RAG systems send the same long system prompt, tool definitions and examples on every request. OpenAI caches long prompt prefixes automatically, and Anthropic lets you mark cache breakpoints explicitly. Both charge much less for cached input tokens and return the first token faster. Check the current pricing pages for exact numbers, since they change.
- **The rule is simple and easy to break.** The cache matches an exact **prefix**. Put the user's question before the system prompt, or put "Current time: 10:15:03" at the top, and the hit rate drops to zero. Nothing errors; the bill just stays high.
- **It tests whether you can reason about a system you don't control** from its documented rules, and turn that into code: prefix math, stable sorting, a linter, and a cost model.

**What's expected from a 2-year AI engineer:** know that caching works on exact prefixes, structure prompts from most stable to least stable, spot cache busters in code review, and estimate savings well enough to justify the work.

## The key idea

A prompt is a stack of sections. Put the ones that never change at the top and the ones that change every request at the bottom.

```
bad (dynamic first)                    good (static first)
┌────────────────────────┐             ┌────────────────────────┐
│ Q: how do refunds work │ ← changes   │ system prompt          │ ┐
│ system prompt          │             │ tool definitions       │ │ identical on every
│ tool definitions       │             │ today's date           │ │ request → cached
│ user profile           │             │ user profile           │ ┘ (within a session)
└────────────────────────┘             │ Q: how do refunds work │ ← only this is new
 shared prefix: 0 tokens               └────────────────────────┘
```

Providers cache in blocks, not single tokens. For example, OpenAI documents caching for prompts of at least 1,024 tokens, with the cached part growing in 128-token steps. That's why `cacheableLength` rounds down:

```
prefix 1151 tokens, min 1024, step 128 → 1024 + floor(127 / 128) × 128 = 1024
prefix 1152 tokens                      → 1024 + 1 × 128           = 1152
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Prefix and block math | Character-level LCP; round down to the provider's block rules. |
| L2 | Section ordering and linting | Stable sort by volatility rank; regex linter for dates, times and UUIDs in static sections. |
| L3 | Savings estimate | Simulate requests in order; each reuses its longest prefix with any earlier prompt. |

**Stable sort matters.** Within the static group, the order of system prompt and tools must be the same on every request. `Array.prototype.sort` is guaranteed stable in modern JavaScript (ES2019 and later), so ties keep input order. A hand-written unstable sort could swap two static sections between requests and break the prefix.

**Why lint only static sections.** A date in the "daily" section is expected: it changes once a day, and everything above it stays cached. The same date inside the system prompt is a bug, because it changes the very first tokens.

**What the simplified model leaves out.** Real caches expire (often after a few minutes without use), so savings depend on traffic. Anthropic also charges *more* than the normal input price to write a prefix into the cache, so caching a prefix that's used only once costs money. And a cache lives on the provider's side, possibly per server or region, so hit rates are never perfect. Mention these when presenting estimates.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core pieces:

```ts
export function cacheableLength(prefixTokens: number, rules: CacheRules): number {
  if (!(rules.minTokens >= 1) || !(rules.increment >= 1)) throw new RangeError('minTokens and increment must be >= 1');
  if (prefixTokens < rules.minTokens) return 0;
  return rules.minTokens + Math.floor((prefixTokens - rules.minTokens) / rules.increment) * rules.increment;
}

export function orderSections(sections: Section[]): Section[] {
  return [...sections].sort((a, b) => RANK[a.volatility] - RANK[b.volatility]); // stable
}

// inside estimateSavings
prompts.forEach((p, i) => {
  const tokens = opts.countTokens(p);
  totalTokens += tokens;
  let best = 0;
  for (let j = 0; j < i; j++) best = Math.max(best, commonPrefixLength(prompts[j]!, p));
  if (best > 0) cachedTokens += Math.min(tokens, cacheableLength(opts.countTokens(p.slice(0, best)), opts));
});
```

## Complexity

- `commonPrefixLength`: O(min(|a|, |b|)). `commonPrefix`: O(total length).
- `orderSections`/`buildPrompt`: O(s log s) for s sections plus the text length.
- `findCacheBusters`: O(L) per regex.
- `estimateSavings`: O(n² × L) for n prompts of length L, because each prompt is compared with every earlier one. For large logs, insert prompts into a trie (or compare only with the previous few prompts of the same template) to get O(n × L).

## Common mistakes

1. Putting the user's message, retrieved documents or a timestamp before the system prompt.
2. Building the system prompt with `new Date()` or a request id inside it, so no two requests share a prefix.
3. Serialising tool definitions or JSON with unstable key order, so "identical" prompts differ by a few characters.
4. Assuming every shared token is cached, instead of rounding to the provider's minimum and block size.
5. Sorting sections with an unstable or non-deterministic comparator.
6. Mutating the caller's section array while sorting.
7. Reporting savings without mentioning cache expiry and write costs.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| commonPrefixLength / commonPrefix edge cases | Empty, identical, disjoint and single inputs. |
| cacheableLength boundaries | Exactly at the minimum, just below a step, exactly at a step. |
| invalid rules | Bad config fails with a `RangeError`. |
| orders by volatility, stable within groups | The core ordering rule. |
| does not mutate input | Pure function. |
| buildPrompt separator and empty | Joining is correct. |
| findCacheBusters finds timestamp, UUID, date in order | The linter catches common busters. |
| lint only static sections | Daily dates are allowed below the static part. |
| first request never cached; worked example | The simulation and the money formula. |
| static-first vs dynamic-first | Ordering changes savings from 60 tokens to 0. |
| below minimum saves nothing; empty list | Edge cases. |

## How to test

```bash
cd practice/ai
npm test -- 046
npx vitest 046                  # watch mode
npx vitest run 046 -t "L2"      # one level
npm run test:solution -- 046
```

## Follow-up questions to expect

- **"Where do retrieved RAG documents go?"** After everything stable and before the question. They change per query, so they're dynamic, but if a user asks follow-ups about the same documents, keeping them in the same position lets the conversation reuse them.
- **"How do you measure the real hit rate?"** Providers report cached tokens in the usage block of each response. Log it per feature and alert if the cached fraction drops after a deploy, which usually means someone added a dynamic value near the top.
- **"How does this interact with multi-turn chat?"** Chat history is append-only, so each turn's prompt extends the previous one. With Anthropic you move the cache breakpoint forward each turn. Truncating old messages from the front breaks the prefix, so prefer summarising in larger, less frequent steps.
- **"When is caching not worth it?"** Short prompts below the minimum, prompts that are unique per request, and low traffic where the cache expires between requests (and you'd pay write premiums for nothing).
- **"How is this different from a response cache?"** A response cache (question 042) skips the model call entirely and returns an old answer. Prompt caching still runs the model and produces a fresh answer; it just reuses the processing of the shared prefix. It's always safe for correctness.
