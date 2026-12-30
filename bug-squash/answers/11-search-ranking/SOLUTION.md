# 11 · Product search ranking: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Can you go from a failing assertion to the line that causes it without guessing?
- **Reading unfamiliar code fast.** Six small files, one pipeline: tokenize, score, filter, sort, paginate. You need that map in your head in the first five minutes.
- **Using AI critically.** Two of these bugs show up far away from their cause. An assistant that only sees the failing test will happily patch the wrong layer.
- **Explaining fixes.** For each bug, one sentence on what was wrong and why the fix is right.

What interviewers score: how many bugs you fixed, whether each fix is small and in the right place, whether you wrote a test for the support tickets before fixing them, and how you used the AI (did you check its answer, or paste it in?).

## Suggested approach for the 45 minutes

1. **(3 min)** Run `npm test -- 11`. Read every failure message, not just the first one. Group them: which ones could share a cause?
2. **(5 min)** Map the pipeline. Open `search.ts` and follow `search()` top to bottom. Note where each helper is called.
3. **(20 min)** Fix the failing tests, one bug at a time. After each fix, run the whole suite. Commit (or note) each fix separately.
4. **(12 min)** For each support ticket, write a failing test first, then fix.
5. **(5 min)** Run `npm run check -- 11`. Write your one-line notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | `search.ts` | Query not normalized (case-sensitive search) |
| 2 | L1 | `pagination.ts` | `totalPages` rounds down, last page lost |
| 3 | L2 | `scoring.ts` | Unrated product gets a `NaN` score and vanishes |
| 4 | L2 | `filters.ts` | `Object.assign` mutates the shared default filters |
| 5 | L3 | `filters.ts` | Max price is exclusive |
| 6 | L3 | `search.ts` | Popularity tie-break sorted the wrong way |

### Bug 1 (L1): query is not normalized

- **Symptom:** `search({ query: 'Steam IRON' })` returns nothing. Lower-case queries work.
- **Where:** `search.ts`, `ProductSearch.search`.
- **Root cause:** product fields go through `normalize()` (lower-case, strip accents) when the index is built, but the query only gets `.trim()`. So `IRON` never equals `iron`.
- **Fix:**

```diff
-import { tokenize } from './text';
+import { normalize, tokenize } from './text';
 ...
-    const terms = tokenize(request.query.trim());
+    const terms = tokenize(normalize(request.query));
```

- **How to find it:** the failing test says "regardless of how the user typed it". Compare how the two sides of the comparison are built: `fieldTerms` calls `normalize`, the query path does not. When matching fails, always check that both sides went through the same pipeline.
- **Good prompt for the AI:** "Product terms are built with `fieldTerms` in text.ts. Query terms are built in search.ts. Do both go through the same normalization? Show me the difference before suggesting a fix."
- **Where AI goes wrong:** it often suggests `request.query.toLowerCase()`. That passes the test but still fails for accents ("Café" vs "cafe"), because it duplicates half of `normalize` instead of reusing it. Use the same function on both sides.

### Bug 2 (L1): last page lost

- **Symptom:** 25 items with page size 10 report `totalPages: 2`, and asking for page 3 gives items 11 to 20 again.
- **Where:** `pagination.ts`, `paginate`.
- **Root cause:** `Math.floor(25 / 10)` is 2. A partial last page still counts as a page, so it must be `Math.ceil`. The clamp then pulls page 3 back to page 2.
- **Fix:**

```diff
-  const totalPages = Math.max(1, Math.floor(items.length / size));
+  const totalPages = Math.max(1, Math.ceil(items.length / size));
```

- **How to find it:** try the numbers by hand. 25 items, 10 per page: how many pages? Then read the one line that computes it.
- **Good prompt for the AI:** "With 25 items and pageSize 10, what does this function return for totalPages and for page 3? Walk through it line by line."
- **Where AI goes wrong:** it sometimes "fixes" the clamp (removes `Math.min(totalPages, …)`) so page 3 works. Then `totalPages` is still wrong and the UI hides the page-3 button.

### Bug 3 (L2): unrated products disappear from search

- **Symptom:** searching "kettle" returns 2 kettles instead of 3. The Butterfly glass kettle is missing.
- **Where:** the symptom is in `search.ts` (the `r.score > 0` filter drops it). The cause is in `scoring.ts`, `averageRating`.
- **Root cause:** the Butterfly kettle is new: `ratingSum: 0, ratingCount: 0`. `0 / 0` is `NaN`. `NaN` flows through `ratingBoost` and `scoreProduct`, and `NaN > 0` is `false`, so the product is filtered out as "no match". `NaN` in a sort comparator is also treated as "equal", so even if it survived the filter it would sort unpredictably.
- **Fix:**

```diff
 export function averageRating(product: Product): number {
+  if (product.ratingCount === 0) return 0;
   return product.ratingSum / product.ratingCount;
 }
```

- **How to find it:** find what is different about the missing product. It's the only one with `ratingCount: 0`. Then log `scoreProduct` for it: `NaN`. Follow `NaN` back to the division. Any `a / b` where `b` can be zero deserves a look.
- **Good prompt for the AI:** "The product p04 is missing from the results. Here is the catalog entry, scoring.ts and search.ts. Trace the score for p04 step by step and tell me where it stops being a normal number."
- **Where AI goes wrong (the AI trap):** paste only the failing test and the assistant usually edits `search.ts`: `scored.filter((r) => r.score > 0 || Number.isNaN(r.score))`, or `score: scoreProduct(...) || 0` (which also turns the product's real text score into 0, so it would sort last and could still be dropped). Both patch the symptom one layer too high. `NaN` is still produced, still leaks into `compareResults`, and any other caller of `ratingBoost` (a "top rated" widget, say) is still broken. Fix it where the `NaN` is born.

### Bug 4 (L2): filters leak from one search into the next

- **Symptom:** a shopper filters by brand "Bata", then clears the filter. The second search still shows only Bata.
- **Where:** `filters.ts`, `resolveFilters`. The symptom shows up in a *later* call, which is why it's L2.
- **Root cause:** `Object.assign(DEFAULT_FILTERS, overrides)` copies the overrides **into** the module-level defaults object and returns it. The defaults now contain `brands: ['Bata']` for every future search in the process. In production this leaks one user's filters into another user's results.
- **Fix:**

```diff
-  return Object.assign(DEFAULT_FILTERS, overrides);
+  return { ...DEFAULT_FILTERS, ...overrides };
```

(`Object.assign({}, DEFAULT_FILTERS, overrides)` is equally fine.)

- **How to find it:** the test does two searches. The first is right, the second is wrong. Wrong output that depends on an *earlier* call means shared mutable state. Search for module-level objects and anything that writes to them. `Object.assign` with a non-empty first argument is a classic.
- **Good prompt for the AI:** "The second search returns results filtered by the first search's brand. What state survives between calls to `search`? List every module-level variable that gets written to."
- **Where AI goes wrong:** it may suggest creating a new `ProductSearch` per request, or resetting state in the test with `beforeEach`. That hides the bug in tests and leaves it in production. Another common suggestion is `Object.freeze(DEFAULT_FILTERS)`, which is a good guard, but on its own makes `Object.assign` throw, so you still need the spread fix.

### Bug 5 (L3): "up to ₹499" excludes ₹499

- **Symptom:** ticket #4471. A product priced exactly at the slider's maximum is hidden.
- **Where:** `filters.ts`, `matchesFilters`.
- **Root cause:** `>=` instead of `>`. The type docs say both bounds are inclusive. Notice the min-price check is already right, so the two bounds were inconsistent.
- **Fix:**

```diff
-  if (filters.maxPricePaise !== undefined && product.pricePaise >= filters.maxPricePaise) return false;
+  if (filters.maxPricePaise !== undefined && product.pricePaise > filters.maxPricePaise) return false;
```

- **How to find it:** the ticket gives you the exact boundary value. Write `matchesFilters(bottle, { maxPricePaise: 49900 })` as a test, see it fail, then read the comparison.
- **Good prompt for the AI:** "The `SearchFilters` type says both price bounds are inclusive. Check that `matchesFilters` treats min and max the same way."
- **Where AI goes wrong:** asked about "₹499 doesn't show", an assistant may blame float money or rupees-vs-paise and suggest `Math.round`. Prices here are integer paise, so there's no rounding problem. Check units first, then the operator.

### Bug 6 (L3): least popular first on ties

- **Symptom:** ticket #4502. On browse pages (empty query, so every score is 0) the least popular products come first. In search, equal scores are also ordered from least to most popular.
- **Where:** `search.ts`, `compareResults`.
- **Root cause:** `a.popularity - b.popularity` sorts ascending. The comment above the function says high popularity first. The score line uses `b - a`; the next line flipped the order.
- **Fix:**

```diff
-    return a.product.popularity - b.product.popularity;
+    return b.product.popularity - a.product.popularity;
```

- **How to find it:** reproduce with an empty query and a category filter. Every score is 0, so the order comes only from the tie-breakers. That isolates the second line of the comparator.
- **Good prompt for the AI:** "In `compareResults`, for each line, say whether it sorts ascending or descending and compare it with the doc comment."
- **Where AI goes wrong:** it sometimes adds a separate `if (terms.length === 0) matched.sort(byPopularity)` branch for browse pages. That fixes browse and leaves search ties wrong. One comparator, fixed once.

## Regression tests to write

```ts
import { matchesFilters, ProductSearch, compareResults } from '../src/index';
import { catalog, ids } from '../tests/fixtures';

it('max price is inclusive', () => {
  const bottle = catalog()[2]!; // ₹499
  expect(matchesFilters(bottle, { maxPricePaise: 49900 })).toBe(true);
});

it('browse page shows best sellers first', () => {
  const search = new ProductSearch(catalog());
  const res = search.search({ query: '', filters: { category: 'footwear' } });
  expect(ids(res.items)).toEqual(['p06', 'p05', 'p11']); // 1800, 1500, 1300
});

it('equal scores: higher popularity first', () => {
  const [a, b] = catalog();
  const low = { product: { ...a!, popularity: 10 }, score: 3 };
  const high = { product: { ...b!, popularity: 500 }, score: 3 };
  expect([low, high].sort(compareResults)[0]!.product.popularity).toBe(500);
});
```

## Using AI well in this round

1. **Give it the failing test and the code path**, not just the test. For bug 3, include `scoring.ts`; otherwise it can only patch `search.ts`.
2. **Ask it to explain before it fixes.** "Trace the value of `score` for p04" finds the `NaN`. "Make this test pass" finds a workaround.
3. **Ask for the smallest change.** Every fix here is one or two lines. If the AI proposes a new function or a rewrite, push back.
4. **Check it didn't touch tests or fixtures.** Assistants sometimes "fix" a test by changing the expected array.
5. **Run the full suite after every fix.** Bug 2 and bug 4 can each make several tests fail; fixing one can change which others fail.
6. **Be suspicious of fixes in the layer where the symptom appears.** Ask: "Is this the place where the wrong value is created, or where it's noticed?"
7. **Keep a log.** One line per bug, as you go. It's what you'll present at the end.

## How to test

```bash
npm test -- 11                 # visible tests against your src/
npx vitest 11                  # watch mode while you fix
npm run check -- 11            # visible tests + checks for the support tickets
npm run test:solution -- 11    # reference solution
npm run check:solution -- 11   # reference solution with checks
```

## What interviewers ask afterwards

- **"How would you stop the `NaN` class of bug?"** Validate at the boundary (a product with `ratingCount: 0` is valid, so the code must handle it), use a helper like `safeDivide`, and add a property test: "every product's score is a finite number". An ESLint rule can't catch this; a test can.
- **"How do you avoid shared-default mutation?"** `Object.freeze` the defaults (so mutation throws in strict mode), mark them `Readonly<SearchFilters>` in TypeScript, and prefer spread over `Object.assign` with a real target. Code review checklist item: "is any module-level object written to?"
- **"Why does the comparator need a final tie-break on id?"** Without a total order, equal items can swap between requests (for example after the catalog is reloaded in a different order), so the same product shows on page 1 and page 2. A fully deterministic order makes pagination stable.
- **"Offset pagination has other problems. What would you use at scale?"** Cursor (keyset) pagination: return the last `(score, popularity, id)` and ask for items after it. It doesn't skip or repeat items when the catalog changes between page loads, and it doesn't get slower on deep pages.
- **"How would you test ranking changes safely?"** A golden set of queries with expected top results, checked in CI, plus offline metrics (NDCG, click-through) before an A/B test.
