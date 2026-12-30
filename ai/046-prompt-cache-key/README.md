# 046 · Prompt Caching Planner

**Topic:** provider prompt caching · **Why it matters:** providers like OpenAI and Anthropic can reuse the work for a prompt **prefix** they've seen recently, and charge much less for those tokens. You only get the discount if the start of your prompt is byte-for-byte identical across requests, so the order of your prompt sections decides your bill.

Build helpers that find the shared prefix, order prompt sections to maximise it, catch values that break it, and estimate the savings. Write your code in `src/index.ts`. Everything here is pure functions.

```bash
npm test -- 046
npm run test:solution -- 046
```

---

## L1 · Compute the stable prefix

```ts
commonPrefix(['You are a bot. Q: hi', 'You are a bot. Q: bye']); // 'You are a bot. Q: '
cacheableLength(1151, { minTokens: 1024, increment: 128 });     // 1024
```

- `commonPrefixLength(a, b)`: number of leading characters that are identical (compare UTF-16 code units).
- `commonPrefix(prompts)`: the longest prefix shared by **all** prompts. `[]` gives `''`; one prompt gives itself.
- `cacheableLength(prefixTokens, { minTokens, increment })`: how many prefix tokens a provider would actually cache. If `prefixTokens < minTokens`, `0`. Otherwise `minTokens + floor((prefixTokens - minTokens) / increment) × increment`. If `minTokens < 1` or `increment < 1`, throw a `RangeError`.

## L2 · Order sections static → dynamic

```ts
type Volatility = 'static' | 'daily' | 'session' | 'request';
type Section = { name: string; text: string; volatility: Volatility };
```

- `orderSections(sections)` returns a **new** array sorted by volatility in the order `static`, `daily`, `session`, `request`. Sections with the same volatility keep their original relative order. Don't mutate the input.
- `buildPrompt(sections, separator = '\n\n')`: order the sections, then join their `text` with the separator.
- `findCacheBusters(text)`: values that change on every request and silently break the cache. Return every match, in the order they appear in the text, of:
  - an ISO date `YYYY-MM-DD`, optionally followed by a time: `T` or a space, `HH:MM`, optional `:SS` with optional fractional seconds, optional `Z` or `±HH:MM` / `±HHMM`;
  - a UUID: `8-4-4-4-12` hex digits, case-insensitive.
- `lintSections(sections)`: `{ section: name, match }` for every buster found in a section whose volatility is `'static'`, in section order. Other sections are allowed to change.

## L3 · Estimate savings

- `estimateSavings(prompts, opts)` simulates sending the prompts in order. `opts` has `countTokens`, `minTokens`, `increment`, `inputPerMillion` and `cachedPerMillion`.
- For request `i`, find the **longest** common prefix with any earlier prompt (`0..i-1`). Its cached tokens are `cacheableLength(countTokens(thatPrefix), opts)`, capped at the request's own token count. The first request is never cached.
- Return `{ requests, totalTokens, cachedTokens, costWithoutCache, costWithCache, savings, savingsPct }`:
  - `costWithoutCache = totalTokens × inputPerMillion / 1e6`
  - `costWithCache = ((totalTokens - cachedTokens) × inputPerMillion + cachedTokens × cachedPerMillion) / 1e6`
  - `savings = costWithoutCache - costWithCache`; `savingsPct = savings / costWithoutCache × 100`, or `0` when there's no cost.
- Ignore cache expiry and any extra price for cache writes (see SOLUTION.md for why they matter in real life).

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
