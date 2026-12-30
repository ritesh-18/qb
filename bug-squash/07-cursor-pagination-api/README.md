# 07 · Cursor pagination API

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the `GET /orders` endpoint of a merchant dashboard. It lists orders sorted by creation time and pages through them with an opaque cursor, so clients can scroll without offsets. `src/handler.ts` parses the query string, `src/paginate.ts` does the sorting, filtering and paging, `src/cursor.ts` encodes and decodes cursors, `src/sort-key.ts` defines the sort order, `src/order-store.ts` is an in-memory orders table, and `src/export.ts` is the nightly export that walks every page.

## Your job
1. Run `npm test -- 07`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 07` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #881 (partner: ShipFast integration team)**
> "Our sync job calls `/orders?limit=&order=asc` when the user hasn't picked a page size. Since your last release it gets back `items: []` and `hasMore: false`, so our side thinks the merchant has no orders at all. If we leave out `limit` completely it works."

> **Ticket #893 (on-call, from the alerts channel)**
> "PagerDuty fired at 02:10 for a burst of HTTP 500s on `/orders`. The logs show `SyntaxError: Unexpected end of JSON input` from cursor decoding. Looks like a client that cuts long URLs is sending truncated cursors. A bad cursor should be the client's problem (a 400), not a 500 that wakes us up."

> **Ticket #902 (ops)**
> "The nightly export does one more request than it needs whenever the number of orders divides evenly by the page size. The last request always comes back empty. Not urgent, but it doubles the export time for small merchants."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 07               # visible tests against src/
npx vitest 07                # watch mode while you work
npm run check -- 07          # visible tests + hidden-style checks against src/
npm run test:solution -- 07  # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/07-cursor-pagination-api/SOLUTION.md). It contains spoilers.
