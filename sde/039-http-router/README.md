# 039 · HTTP router with params

**Topic:** tries, backtracking, HTTP semantics · **Asked at:** Postman, Cloudflare, Razorpay, Paytm, Atlassian, any team that builds API gateways

Build the router inside a web framework: given a method and a URL, find the handler and extract path parameters. Then add wildcards, correct 404/405 answers, route priority and query parsing. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 039                  # your code
npm run test:solution -- 039     # the reference solution
```

---

## L1 · Static routes by method

```ts
const r = new Router<string>();
r.add('GET', '/users', 'listUsers');
r.add('POST', '/users', 'createUser');
r.match('GET', '/users');    // { status: 200, handler: 'listUsers', params: {}, query: {} }
r.match('GET', '/nope');     // { status: 404 }
```

- `add(method, path, handler)`. `method` is case-insensitive (store it uppercase). `path` must start with `/`, or throw an `Error` containing `must start with`.
- Paths are split on `/`. Empty segments are ignored, so `/a/b/`, `/a//b` and `/a/b` are the same path, and `/` is the root.
- Paths are case-sensitive.
- Adding the same method and path twice throws an `Error` containing `duplicate`.
- `match(method, url)` returns `{ status: 200, handler, params, query }` or `{ status: 404 }`. (`query` is `{}` until L3.)

## L2 · Params, wildcards, 404 vs 405

- A segment `:name` matches any single segment and captures it as `params.name`, URL-decoded (`a%20b` → `a b`). Names are letters, digits and `_`; an invalid or empty name throws an `Error` containing `parameter`. The same name twice in one path throws an `Error` containing `duplicate parameter`.
- Different routes may use different names at the same position (`/p/:id` and `/p/:slug/comments`).
- A final segment `*` matches **one or more** remaining segments, captured as `params['*']` (joined with `/`, each segment decoded). `*` anywhere else throws an `Error` containing `wildcard`.
- If no route matches the path for any method: `{ status: 404 }`.
- If the path matches routes, but none for this method: `{ status: 405, allowed }`, where `allowed` is every method that would match this path, sorted alphabetically.

## L3 · Priority, backtracking, query parsing

- When several routes match, prefer **static > param > wildcard**, segment by segment from the left. `/users/me` beats `/users/:id`, which beats `/users/*`.
- If the preferred branch fails deeper down, **backtrack**: with `/users/me/settings` and `/users/:id/posts`, the URL `/users/me/posts` matches the second route with `id = 'me'`.
- Method matters during the search: if the best path match doesn't have the method, keep looking at less specific matches. Only return 405 if no matching route has the method.
- Store routes in a **trie** (one node per segment), so matching costs about the number of segments, not the number of routes. 100k matches against 1,000 routes must be well under 1.5 s.
- `match` takes a full URL: everything after `?` is the query string, and anything after `#` is ignored.
- Export `parseQuery(qs)`: split on `&`, skip empty parts, split each part on the first `=` (no `=` means the value is `''`). Replace `+` with a space, then URL-decode keys and values. A key that appears more than once gives an array of values in order.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
