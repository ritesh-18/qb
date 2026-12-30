# 07 · Cursor pagination API: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Pagination bugs only show up across *several* requests. You need to reproduce them by walking pages, not by looking at one response.
- **Reading unfamiliar code fast.** Six small files. The important ones are `paginate.ts` and `sort-key.ts`.
- **Using AI critically.** The tie-breaking bug has a very tempting wrong fix (`> 0` to `>= 0`) that trades skipped rows for duplicated rows.
- **Explaining fixes.** "Why does a cursor need the id as well as the timestamp?" is a question you should be able to answer in one sentence.

Interviewers score: how many bugs you fixed, how small and correct the fixes are, whether you wrote a test before fixing each ticket, and how you used the AI.

## Suggested approach for the 45 minutes

1. **0 to 5 min.** `npm test -- 07`. Four failures. Read the names: "exactly full", "newest first", "same millisecond", "last inserted".
2. **5 to 10 min.** Read `listOrders` top to bottom. It's the heart of the code: copy rows, filter, sort, apply the cursor, take `limit + 1`.
3. **10 to 30 min.** Fix the failing tests one by one. The test helper `walk()` is your reproduction tool.
4. **30 to 45 min.** Tickets #881 and #893 point straight at `parseLimit` and `decodeCursor`. Write a test for each first. Ticket #902 is a symptom of a bug you may already have fixed: check it.
5. **Last 5 min.** `npm run check -- 07` and your notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | paginate.ts | `hasMore` true on an exactly-full last page |
| 2 | L1 | paginate.ts | Cursor ignores the sort direction |
| 3 | L2 | sort-key.ts | No tie-breaker: equal timestamps are skipped |
| 4 | L2 | order-store.ts | `all()` returns the internal array, which gets sorted in place |
| 5 | L3 | handler.ts | Empty or non-numeric `limit` gives an empty page |
| 6 | L3 | cursor.ts | Malformed cursor throws a 500 instead of a 400 |

Ticket #902 (an extra empty page in the export) is Bug 1 seen from another angle.

### Bug 1 (L1): `hasMore` true on an exactly-full last page

- **Symptom:** with 4 orders and `limit: 2`, page 2 says `hasMore: true` and returns a cursor. Following it gives an empty page.
- **Where:** `src/paginate.ts`, `listOrders`.
- **Root cause:** the code fetches `limit + 1` rows to look one ahead. There is another page only if the extra row exists, which means `window.length > limit`. `>=` is also true when exactly `limit` rows are left.
- **Fix:**
  ```diff
  -  const hasMore = window.length >= query.limit;
  +  const hasMore = window.length > query.limit;
  ```
- **How to find it:** write out the cases by hand: 2 rows left with limit 2 → window has 2 → no more. 3 rows left → window has 3 → more. Then check which comparison gives that.
- **Good prompt for the AI:** "We fetch `limit + 1` rows to detect a next page. For `limit = 2`, list what `window.length` is when 1, 2 and 3 rows remain, and what `hasMore` should be in each case."
- **Where AI goes wrong:** it may suggest removing the lookahead and doing a second `count` query, or changing `slice(0, limit + 1)` to `slice(0, limit)`. The first adds a query per page. The second makes `hasMore` impossible to compute correctly.

### Bug 2 (L1): Cursor ignores the sort direction

- **Symptom:** walking newest first, page 2 repeats page 1's rows (or rows from the wrong end).
- **Where:** `src/paginate.ts`, the cursor filter.
- **Root cause:** rows are sorted with `direction * compareKeys(...)`, but the cursor filter uses plain `compareKeys(o, after) > 0`, which means "after the cursor in ascending order". In descending order "after" means "smaller".
- **Fix:**
  ```diff
  -    rows = rows.filter((o) => compareKeys(o, after) > 0);
  +    rows = rows.filter((o) => direction * compareKeys(o, after) > 0);
  ```
- **How to find it:** the ascending walk passes and the descending walk fails. Look for the place where direction is *not* applied. Sort and filter must use the same comparison.
- **Good prompt for the AI:** "The sort uses `direction * compareKeys`. Does the cursor filter agree with it for `order = 'desc'`? Show what rows page 2 contains for 5 orders and limit 2."
- **Where AI goes wrong:** a common suggestion is to reverse the array at the end for descending order (`items.reverse()`), which gives the right order within one page but the wrong rows across pages.

### Bug 3 (L2): No tie-breaker: equal timestamps are skipped

- **Symptom:** three orders created in the same millisecond (a bulk import). Walking with `limit: 2`, one of them never appears.
- **Where:** `src/sort-key.ts`, `compareKeys`. The symptom shows in `paginate.ts`, but the cause is the shared comparator.
- **Root cause:** `compareKeys` compares only `createdAt`. Two different orders with the same timestamp compare as equal (`0`). The cursor filter keeps rows strictly *after* the cursor (`> 0`), so every row with the same timestamp as the last row on the page is dropped. A cursor must point at a unique position, and timestamps aren't unique. That's why the cursor already stores `id`: the comparator has to use it.
- **Fix:**
  ```diff
  -  return a.createdAt - b.createdAt;
  +  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  +  if (a.id === b.id) return 0;
  +  return a.id < b.id ? -1 : 1;
  ```
- **How to find it:** add a log of the cursor and of `compareKeys(o, after)` for every row on page 2. The missing rows all compare as `0`.
- **Good prompt for the AI:** "The cursor encodes `{createdAt, id}`. `compareKeys` only uses `createdAt`. With 3 rows that share a timestamp and limit 2, which rows does page 2 return, and why? What makes a cursor position unique?"
- **Where AI goes wrong (the trap in this question):** paste the failing test and most assistants suggest changing the filter from `> 0` to `>= 0`. That stops rows being skipped, but now the last row of every page also appears as the first row of the next page whenever timestamps tie, and in the worst case (a page entirely of one timestamp) the client loops forever. Another common wrong fix is to de-duplicate by id in the handler. The real fix is to make the sort order total, in the shared comparator, so sort and cursor agree.

### Bug 4 (L2): `all()` returns the internal array, which gets sorted in place

- **Symptom:** after someone views the order list, the "latest order" widget shows the wrong order.
- **Where:** `src/order-store.ts`, `all()`. The symptom appears in `lastInserted()`, after a call to `listOrders` in another file.
- **Root cause:** `all()` returns the store's own array. When no status filter is set, `listOrders` sorts that array in place with `rows.sort(...)`. The store relies on insertion order (`lastInserted` takes the last element), so a read operation corrupts it.
- **Fix:**
  ```diff
  -    return this.rows;
  +    return [...this.rows];
  ```
- **How to find it:** the test only fails *after* `handleListOrders` is called. Comment out that call and it passes. "A read changes later results" means shared mutable state. Look for `.sort`, `.reverse`, `.splice` on arrays you didn't create.
- **Good prompt for the AI:** "`lastInserted()` returns the wrong row, but only after `listOrders` runs. Which arrays are shared between `OrderStore` and `listOrders`, and which calls mutate them?"
- **Where AI goes wrong:** it often suggests copying in `listOrders` (`[...store.all()].sort(...)`). That fixes this caller, but every other caller of `all()` can still corrupt the store. Fix the owner: the store should never hand out its internal array. (Copying in both places is fine as defence in depth.)

### Bug 5 (L3): Empty or non-numeric `limit` gives an empty page

- **Ticket:** #881, `?limit=` returns `items: []`, `hasMore: false`.
- **Where:** `src/handler.ts`, `parseLimit`.
- **Root cause:** the code handles a *missing* `limit` (`undefined`) but not an empty or junk one. `parseInt('')` is `NaN`. `Math.max(1, NaN)` is `NaN`, so the limit is `NaN`. `slice(0, NaN + 1)` returns `[]`, and `0 > NaN` is false, so `hasMore` is false. Nothing throws. The response just looks like "no orders".
- **Fix:**
  ```diff
  -  if (raw === undefined) return DEFAULT_LIMIT;
  -  const n = Number.parseInt(raw, 10);
  +  const n = Number.parseInt(raw ?? '', 10);
  +  if (Number.isNaN(n)) return DEFAULT_LIMIT;
     return Math.min(MAX_LIMIT, Math.max(1, n));
  ```
  Returning a 400 for `limit=abc` is also a defensible choice. Say which you picked and why.
- **How to find it:** the ticket says "if we leave out `limit` it works". So compare missing against empty: `parseLimit(undefined)` against `parseLimit('')`.
- **Good prompt for the AI:** "What does `parseLimit` return for `undefined`, `''`, `'abc'`, `'0'` and `'500'`? Which of those break `listOrders`?"
- **Where AI goes wrong:** it may add `if (!query.limit) return { items: [], ... }` style guards in `listOrders`, or `query.limit || 20` there. That hides `NaN` deep in the stack. Validate input at the edge, where the string arrives.

### Bug 6 (L3): Malformed cursor throws a 500 instead of a 400

- **Ticket:** #893, 500s from `SyntaxError: Unexpected end of JSON input`.
- **Where:** `src/cursor.ts`, `decodeCursor`.
- **Root cause:** the handler turns `InvalidCursorError` into a 400. But `JSON.parse` throws a `SyntaxError`, not an `InvalidCursorError`, so it escapes as an unhandled exception. The checks for missing fields work (there's a visible test for that), which is why nobody noticed.
- **Fix:**
  ```diff
  -  const data: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  +  let data: unknown;
  +  try {
  +    data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  +  } catch {
  +    throw new InvalidCursorError();
  +  }
  ```
- **How to find it:** reproduce with a real cursor cut short: `encodeCursor(...).slice(0, -5)`. The stack trace points straight at `JSON.parse`.
- **Good prompt for the AI:** "List every way `decodeCursor` can throw for untrusted input, and which of those the handler turns into a 400."
- **Where AI goes wrong:** the quick fix is `catch (err) { return 400 }` for *every* error in the handler. That also turns real server bugs into 400s, which hides them from monitoring. Only input errors should become 400s.

## Regression tests to write

```ts
it('uses the default limit when limit is empty or junk', () => {
  for (const limit of ['', 'abc']) {
    const res = handleListOrders(store, { limit });
    expect(res.status).toBe(200);
    if (res.status === 200) expect(res.body.items).toHaveLength(20);
  }
});

it('returns 400 for a truncated cursor', () => {
  const good = encodeCursor({ createdAt: Date.UTC(2026, 0, 1), id: 'o05' });
  expect(handleListOrders(store, { cursor: good.slice(0, -5) }).status).toBe(400);
});

it('needs exactly 3 pages for 30 orders with page size 10', () => {
  expect(exportAllOrders(store, { pageSize: 10 }).pages).toBe(3);
});
```

## Using AI well in this round

1. **Give it the whole data path.** For Bug 3, the assistant needs `sort-key.ts` and `cursor.ts` as well as `paginate.ts`. Without them it will patch `paginate.ts`.
2. **Ask "what does page 2 contain?"** Asking it to simulate two or three pages by hand finds pagination bugs better than asking it to "fix the test".
3. **Make it state the invariant.** "Every row appears exactly once across all pages, in order." Then ask whether the code keeps it when timestamps tie.
4. **Reject `>= 0` style fixes until you've checked duplicates.** A fix for a skip often creates a duplicate.
5. **Ask for the smallest change.** One comparator, one comparison, one copy.
6. **Check it didn't edit tests or helpers in tests.** Especially `walk()`.
7. **Run the full suite after each fix,** because Bugs 2 and 3 interact in descending order.

## How to test

```bash
npm test -- 07               # visible tests against src/
npm run check -- 07          # visible tests + checks against src/
npm run test:solution -- 07  # visible tests against solution/
npm run check:solution -- 07 # everything against solution/
```

## What interviewers ask afterwards

- **Why cursors instead of `OFFSET`?** Offsets skip or repeat rows when rows are inserted or deleted while a client is paging, and `OFFSET 100000` is slow because the database still reads and throws away 100,000 rows. A cursor says "after this exact position", which an index can seek to.
- **What does the SQL look like?** `WHERE (created_at, id) > ($1, $2) ORDER BY created_at, id LIMIT $3 + 1`, with an index on `(created_at, id)`. For descending order, flip both the comparison and the sort.
- **How would you stop this class of bug in future?** A property-based test: generate random orders with many duplicate timestamps and random page sizes, walk all pages, and assert the result equals the fully sorted list. That one test catches Bugs 1, 2 and 3.
- **Should the cursor be signed or encrypted?** It is opaque but not secret. If it holds anything sensitive, or you don't want clients to build their own, sign it (an HMAC) and reject tampered cursors with a 400. Either way, always validate it as untrusted input.
- **What if the client changes `order` or `status` between pages?** The cursor no longer matches the query. Store the sort and filter in the cursor and reject a mismatch, or document that the cursor is only valid for the same query.
