# 093 · Cursor pagination

**Topic:** API design, databases · **Asked at:** API-heavy backend loops (Stripe, Shopify, Slack, Twitter/X, Flipkart, Swiggy)

Build list pagination for an API: first the simple offset version, then opaque cursors that stay correct when many rows share a sort value, and finally cursors that go both ways and stay consistent while rows are being inserted. The functions work on an in-memory array, but each one maps directly to a SQL query. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 093                 # your code
npm run test:solution -- 093    # the reference solution
```

---

## L1 · Offset pagination helper

```ts
paginateOffset([1, 2, 3, 4, 5, 6, 7], 1, 3);
// { items: [1, 2, 3], page: 1, pageSize: 3, total: 7, totalPages: 3, hasNext: true }
paginateOffset([1, 2, 3, 4, 5, 6, 7], 3, 3);
// { items: [7], page: 3, pageSize: 3, total: 7, totalPages: 3, hasNext: false }
```

- `paginateOffset(items, page, pageSize)`. `page` is **1-based**.
- `page` and `pageSize` must be integers `>= 1`, or it throws `RangeError`.
- `totalPages = ceil(total / pageSize)`, so an empty list has `totalPages: 0`.
- A page past the end returns `items: []` and `hasNext: false`. It's not an error.

## L2 · Opaque cursor, stable with ties

- `encodeCursor({ v, id })` returns a **base64url** string (characters `A-Z a-z 0-9 _ -` only) of the JSON `{ v, id }`. `v` is the row's sort value (number or string) and `id` is its id.
- `decodeCursor(cursor)` reverses it. It throws `InvalidCursorError` (exported) if the string is not base64url, is not JSON, or doesn't contain a finite number or string `v` and a string `id`.
- `paginateCursor(rows, { sortBy, limit, after? })` returns `{ items, nextCursor, hasNext, prevCursor, hasPrev }` (the last two are for L3).
  - Rows are ordered by `sortBy(row)` ascending, then by `id` ascending (plain `<` comparison) to break ties. This order is total, so every row has one fixed position.
  - Without `after`, return the first `limit` rows. With `after`, return the first `limit` rows whose key `(v, id)` is **strictly greater** than the cursor's key.
  - `hasNext` is true if more rows exist after the last returned row. `nextCursor` is the cursor of the last returned row when `hasNext` is true, otherwise `null`.
  - `limit` must be an integer from 1 to `MAX_LIMIT` (100), or it throws `RangeError`. An invalid cursor throws `InvalidCursorError`.

## L3 · Bidirectional cursors and consistency during inserts

- Add `before?: string`. With `before`, return up to `limit` rows whose key is **strictly less** than the cursor's key, choosing the ones **closest** to the cursor, and return them in **ascending** order.
- Passing both `after` and `before` throws `RangeError`.
- `hasPrev` is true if rows exist before the first returned row. `prevCursor` is the cursor of the first returned row when `hasPrev` is true, otherwise `null`. So `before: page.prevCursor` gives the page before `page`.
- An empty page has `hasNext: false`, `hasPrev: false` and both cursors `null`.
- Because the cursor stores a key, not a position, the result must be correct when rows have been inserted or deleted between requests, including when the row the cursor points at no longer exists.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
