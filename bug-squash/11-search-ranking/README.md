# 11 · Product search ranking

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the search service for a small Indian e-commerce store (kettles, shoes, pressure cookers). A query is split into terms, each product gets a text score plus a small boost from its star rating, results are filtered, sorted and paginated, and brand facet counts are returned for the sidebar.

Quick tour of `src/`:

- `types.ts`: `Product`, `SearchFilters`, `SearchRequest`, `SearchResponse`. Prices are integer paise.
- `text.ts`: `normalize` (case and accents) and `tokenize` (split, drop stop words).
- `scoring.ts`: per-field weights, rating boost, `scoreProduct`.
- `filters.ts`: default filters and `matchesFilters`.
- `pagination.ts`: 1-based `paginate`.
- `search.ts`: `ProductSearch.search`, which ties it all together, and `compareResults`, the ranking order.

## Your job
1. Run `npm test -- 11`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 11` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Several tests in `tests/` fail. Start there.

### From customers and support

> **Ticket #4471 (customer, Pune):** "I set the price slider to 'up to ₹499' and the Milton steel bottle disappeared, but its price is exactly ₹499. When I move the slider to ₹500 it comes back."

> **Ticket #4502 (category manager, footwear):** "On the Footwear browse page, where the shopper hasn't typed anything, the least popular shoes are at the top. Our best sellers are on the last page. Same thing happens in search when two products match equally well: the one that hardly sells is shown first."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 11                # visible tests against src/
npx vitest 11                 # watch mode
npm run check -- 11           # visible tests + hidden-style checks
npm run test:solution -- 11   # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/11-search-ranking/SOLUTION.md). It contains spoilers.
