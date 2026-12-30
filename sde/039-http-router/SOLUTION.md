# 039 · HTTP router with params: Solution and analysis

## Why interviewers ask this

- **Every backend engineer uses a router; few have thought about how it works.** Express checks routes one by one in order. Fastify (find-my-way), Koa's routers, Go's `httprouter` and Hono use a **radix tree / trie**. Knowing the difference, and why it matters at 1,000 routes, is a good SDE-2 signal.
- **It tests trees plus backtracking** in a setting where the rules (priority, 404 vs 405) come from a real spec. HTTP says a 405 response must list the allowed methods in an `Allow` header.
- **API gateways and service meshes** (Kong, Envoy, AWS API Gateway) do exactly this on every request, so the follow-ups often move to performance and configuration.

**At SDE-2 level, they expect you to:** design a trie with static, param and wildcard children, explain and implement priority with backtracking, get 404 vs 405 right, and talk about trade-offs with the "list of regexes" approach.

## The key idea

One trie node per path segment. Each node has three kinds of children, tried in priority order:

```
routes:  GET /users            GET /users/me
         GET /users/:id        GET /users/:id/posts
         GET /static/*

(root)
 ├─ "users"            routes: {GET}
 │    ├─ "me"          routes: {GET}          ← static child, tried first
 │    └─ :param        routes: {GET}          ← param child, tried second
 │         └─ "posts"  routes: {GET}
 └─ "static"
      └─ *             routes: {GET}          ← wildcard, tried last
```

Matching `/users/me/posts`:

1. `users` → static child.
2. `me` → static child `me` exists, go there. Next segment `posts`: `me` has no children. Dead end, so **backtrack**.
3. Try the param child with `me` as the value. `posts` → static child. End of path, route found: `id = 'me'`.

The method is checked at the end of the path. If a matching node doesn't have the method, remember its methods (for a possible 405) and keep searching.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Static routes, method, 404, duplicates | Trie of `Map<segment, Node>`. Each node holds `Map<method, route>`. Normalise slashes by dropping empty segments. |
| L2 | `:params`, `*`, 405 | One shared param child per node; param **names** are stored on the route, not the node, so different routes can name the same position differently. Wildcard routes stored on the parent node. |
| L3 | Priority, backtracking, query | A generator yields every matching route table in priority order. The first one with the method wins. Query parsed separately. |

### Why store param names on the route?

If the node stored the name, `/p/:id` and `/p/:slug/comments` would conflict at the same node. Some routers (older find-my-way) reject this; others allow it. Storing the names list on each route and the captured **values** during the walk makes it a non-issue.

### Why a generator?

Backtracking search with "first match wins, but remember everything else for 405" is easy to write as a recursive generator: it yields candidates lazily in priority order, and the caller stops at the first one with the right method. Without generators, you'd pass a callback or collect every candidate into an array.

### Worst case

With many param branches, backtracking can explore several paths. For example, routes `/:a/:b/x` and `/s/:b/y` with URL `/s/1/x`. In practice the static-first rule keeps it close to O(segments). Routers like find-my-way have the same behaviour.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private *walk(node: Node<H>, segs: string[], i: number, values: string[]): Generator<Candidate<H>> {
  if (i === segs.length) {
    if (node.routes.size) yield { routes: node.routes, values: [...values] };
    return;
  }
  const seg = segs[i]!;
  const child = node.statics.get(seg);
  if (child) yield* this.walk(child, segs, i + 1, values);          // 1. static
  if (node.param) {                                                  // 2. param
    values.push(decode(seg));
    yield* this.walk(node.param, segs, i + 1, values);
    values.pop();
  }
  if (node.wildcard) yield { routes: node.wildcard, values: [...values, segs.slice(i).map(decode).join('/')] }; // 3.
}

match(method: string, url: string): MatchResult<H> {
  const allowed = new Set<string>();
  for (const c of this.walk(this.root, splitPath(path), 0, [])) {
    const route = c.routes.get(m);
    if (route) return { status: 200, handler: route.handler, params: zip(route.paramNames, c.values), query };
    for (const k of c.routes.keys()) allowed.add(k);
  }
  return allowed.size ? { status: 405, allowed: [...allowed].sort() } : { status: 404 };
}
```

## Complexity

Let `s` be the number of segments in the URL and `R` the number of routes.

| Operation | Time | Notes |
| --- | --- | --- |
| `add` | O(s) | |
| `match` | O(s) typical, more with backtracking | Independent of `R`. A list-of-regexes router is O(R). |
| `parseQuery` | O(length of query) | |
| Space | O(total segments of all routes) | Shared prefixes are stored once. |

## Common mistakes

1. **Looping over every route with a regex.** It works, but it's O(R) per request, and the result depends on registration order, which is a source of bugs.
2. **Returning 404 when the path exists for another method.** Clients and API tools rely on 405 with `Allow`.
3. **No backtracking**: once you go down the static `me` branch, `/users/me/posts` returns 404.
4. **Decoding the whole URL before splitting.** `%2F` turns into `/` and changes the number of segments. Split first, then decode each segment.
5. **Letting `*` match zero segments** without deciding it on purpose: `/static` then matches the file handler with an empty name.
6. **Forgetting to strip `?query` and `#hash`** before matching.
7. **Mutating a shared `values` array** and returning it, so params from one request leak into another. Copy when yielding.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| static routes by method | Basic trie and method table. |
| case rules | Methods normalised, paths not. |
| trailing / repeated slashes, root | Normalisation. |
| prefixes are 404 | A node in the middle isn't a route. |
| duplicates, missing slash | Registration errors. |
| params decoded | Per-segment decoding (mistake 4). |
| wildcard needs one segment | Mistake 5. |
| 405 with sorted methods | Mistake 2. |
| different param names | Names live on routes, not nodes. |
| bad patterns | Validation of `*` and `:`. |
| static > param > wildcard | Priority order. |
| backtracking | Mistake 3. |
| method-aware fallback | Keeps searching for the method before giving a 405. |
| query parsing | `+`, decoding, repeated keys, `#` ignored (mistake 6). |
| 100k matches with 1,000 routes | Trie, not a list (mistake 1). |

## How to test

```bash
cd practice/sde
npm test -- 039
npx vitest 039                  # watch mode
npx vitest run 039 -t "L2"      # one level
npm run test:solution -- 039
```

## Follow-up questions to expect

- **"Radix tree vs trie?"** A radix tree compresses chains of single-child nodes into one node with a longer label (`/api/v1/` as one edge), and can match **inside** segments. It uses less memory and fewer pointer hops. find-my-way and httprouter use radix trees.
- **"Route conflicts at startup."** Detect ambiguous routes when registering (two routes that can match the same URL with the same priority) and fail fast at boot, not at request time. Print the route table in debug mode.
- **"Regex constraints like `/:id(\\d+)`."** Store the regex on the param edge and test it during the walk. Several constrained param children at one node need an order (registration order, or most specific first).
- **"HEAD and OPTIONS."** HEAD should fall back to GET without a body. OPTIONS can be answered automatically with the same `allowed` list the 405 uses, which is also what CORS preflight requests need.
- **"API gateway with 50k routes and hot reload."** Build a new trie in the background and swap the reference atomically, so in-flight requests keep using the old one. Group by host first, then path.
