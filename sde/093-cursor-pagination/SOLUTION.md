# 093 · Cursor pagination: Solution and analysis

## Why interviewers ask this

- **Every list API needs it, and the naive version breaks in production.** `LIMIT 20 OFFSET 10000` makes the database read and throw away 10,000 rows, and if a row is inserted while a user scrolls, they see an item twice or miss one. Cursor (also called keyset) pagination fixes both.
- **It's how real APIs work.** Stripe uses `starting_after` and `ending_before`. Slack, Shopify's GraphQL API and the Twitter/X API return opaque cursors. Infinite-scroll feeds in apps like Instagram or Swiggy's order history are built on the same idea.
- **The tie-break is the real test.** Many candidates encode only `createdAt` in the cursor. When 50 rows share a timestamp and a page ends in the middle of them, rows get skipped or repeated. Interviewers watch for whether you notice.

**At SDE-2 level, they expect you to:** explain why offsets drift and get slow, design a cursor with a unique tie-breaker, write the matching SQL, and discuss backwards paging and what the client should and shouldn't be able to see inside a cursor.

## The key idea

Sort by a **total order**: `(sortValue, id)`. The id is unique, so no two rows have the same key. A cursor is just the key of a boundary row. The next page is "rows with a key greater than the cursor".

```
 sorted by (createdAt, id):
   (100,o01) (200,o02) (200,o03) (200,o04) | (300,o05) (300,o06) ...
                                     ▲
                    nextCursor = base64url({"v":200,"id":"o04"})

 next page SQL:
   SELECT * FROM orders
   WHERE (created_at, id) > (200, 'o04')       -- row-value comparison
   ORDER BY created_at, id
   LIMIT 21                                     -- one extra row tells you hasNext
```

If you encoded only `createdAt = 200`, "greater than 200" would skip o03 and o04 if the page had ended at o02. "Greater or equal" would show o02 again. Only the pair is correct.

Why offsets go wrong when someone inserts a row:

```
 before insert:  [o01 o02 o03 o04] [o05 o06 o07 o08]      page 1 seen
 insert o00:     [o00 o01 o02 o03] [o04 o05 o06 o07]      page 2 by offset shows o04 again
 by cursor:      rows > (200, o04) → [o05 o06 o07 o08]    correct
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Offset pages with totals | Simple and fine for small admin tables. 1-based page. Past-the-end is empty, not an error. |
| L2 | Opaque cursor, `after` | Key = `(sortValue, id)`. Cursor = base64url JSON. Strict `>` comparison. Cap `limit`. |
| L3 | `before`, `prevCursor`, consistency | Take the `limit` rows just below the key, return them ascending. Cursors are keys, not positions, so inserts and deletes don't break them. |

### Why "opaque"?

Clients should treat the cursor as a token and never build or edit one. That lets you change what's inside later (add a second sort column, sign it, switch to a different encoding) without breaking clients. Base64 is **not security**: anyone can decode it. If the cursor must not be forged, sign it with an HMAC, or encrypt it. Always validate a decoded cursor, because it's user input.

### Backwards paging

In SQL, `before` is the same query with the comparison and order flipped, then reversed in code:

```sql
SELECT * FROM orders WHERE (created_at, id) < (300, 'o05')
ORDER BY created_at DESC, id DESC LIMIT 21;   -- then reverse the rows
```

The in-memory version finds the index of the first key `>= before` and takes the `limit` rows before it.

### Trade-offs to mention

- **You lose "jump to page 37".** Cursors only go next and previous. That's fine for feeds and APIs, and less fine for admin tables. Many products show offsets for the first few pages and cursors after that.
- **You lose a cheap exact total.** `COUNT(*)` over a big table is slow anyway. Return an estimate, or nothing.
- **The sort must match an index** on `(created_at, id)`, or the database still scans.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function compareKey(a: CursorData, b: CursorData): number {
  if (a.v < b.v) return -1;
  if (a.v > b.v) return 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;   // the tie-breaker
}

export function encodeCursor(data: CursorData): string {
  return Buffer.from(JSON.stringify({ v: data.v, id: data.id }), 'utf8').toString('base64url');
}

// inside paginateCursor, after sorting rows by key:
if (before) {
  end = keyed.findIndex((k) => compareKey(k.key, before) >= 0);   // first row not < before
  if (end === -1) end = keyed.length;
  start = Math.max(0, end - limit);
} else {
  start = after ? keyed.findIndex((k) => compareKey(k.key, after) > 0) : 0;
  if (start === -1) start = keyed.length;
  end = Math.min(keyed.length, start + limit);
}
const hasNext = last !== undefined && end < keyed.length;
const hasPrev = first !== undefined && start > 0;
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `paginateOffset` | O(pageSize) | In a database, `OFFSET k` costs O(k + pageSize): the skipped rows are still read. |
| `paginateCursor` (in memory) | O(n log n) | Sorting dominates. Fine for the exercise. |
| `paginateCursor` (SQL with an index on `(v, id)`) | O(log n + limit) | An index seek to the key, then a short range scan. Page 1 and page 10,000 cost the same. |
| `encodeCursor`, `decodeCursor` | O(1) | Tiny strings. |

## Common mistakes

1. **No tie-breaker.** A cursor with only the timestamp skips or repeats rows that share it. The "walk every page" test with limits 1 to 11 catches this.
2. **Using `>=` instead of `>`.** The boundary row appears on two pages.
3. **Writing the composite comparison wrongly in SQL**, as `created_at > :v AND id > :id`. It should be `(created_at > :v) OR (created_at = :v AND id > :id)`, or the row-value form `(created_at, id) > (:v, :id)` in PostgreSQL and MySQL.
4. **Treating base64 as protection.** It's an encoding. Validate the decoded content, and sign it if forging would matter.
5. **No cap on `limit`.** A client asks for a million rows and your database falls over.
6. **Returning a `before` page in descending order**, so the UI shows it upside down.
7. **Computing `hasNext` with a second `COUNT` query** instead of fetching `limit + 1` rows.
8. **Sorting by a column without an index**, so the database sorts the whole table on every page.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| offset page and metadata, past the end, empty list, exact multiple | The L1 boundaries, especially `hasNext` on the last full page. |
| invalid page/pageSize | Bad input is rejected with `RangeError`. |
| cursor round-trip is URL-safe | base64url (not base64) so the cursor can go in a query string without escaping. |
| tampered cursors | Decoded input is validated and fails with a specific error. |
| sorted by value then id | The total order. |
| walk every page with limits 1 to 11 | Pages that end inside a run of equal timestamps neither skip nor repeat rows. |
| last page has no cursor | `hasNext`/`nextCursor` agree. |
| `before`, `prevCursor`, short first page | Backwards paging returns the closest rows, in ascending order. |
| inserts between requests | The cursor is stable, and the same scenario with offsets shows duplicates. |
| boundary row deleted | A cursor is a key, so it doesn't need the row to exist. |
| `after` + `before` together | Ambiguous requests are rejected. |

## How to test

```bash
cd practice/sde
npm test -- 093
npx vitest 093                  # watch mode
npx vitest run 093 -t "L2"      # one level
npm run test:solution -- 093
```

## Follow-up questions to expect

- **"Users can sort by price or by name. What changes?"** The cursor must store the sort field, the direction and the value, plus the id. Reject a cursor if it's reused with a different sort, because its key means something else there. You need an index for each supported sort, so limit the choices.
- **"The sort column can change, like `updatedAt`."** A row can move from a page the user already saw to a later one, and be shown twice. Sort by something that doesn't change (creation time, an auto-increment id), or accept it and dedupe on the client by id.
- **"How do you paginate across shards?"** Each shard returns its next `limit` rows after the cursor key. The service merges them (a k-way merge) and takes the first `limit`. The key is global, so the same cursor works on every shard.
- **"Should the cursor expire?"** Keyset cursors don't need to, since they hold no server state. Cursors that point at a stored snapshot or search context (for example Elasticsearch's `scroll` or point-in-time) do expire, and the API should return a clear error such as `410 Gone`.
- **"How would you get a total count?"** Show an estimate from table statistics, cache counts per filter, or show "100+" instead of an exact number. Exact `COUNT(*)` on a large filtered table on every request is the classic slow endpoint.
- **"GraphQL?"** The Relay connection spec is exactly this design: `first/after`, `last/before`, `edges { cursor node }` and `pageInfo { hasNextPage hasPreviousPage startCursor endCursor }`.
