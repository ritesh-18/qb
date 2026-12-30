# 080 · Knowledge Graph Triples

**Topic:** knowledge graphs, GraphRAG · **Why it matters:** vector search finds similar text but struggles with multi-step facts like "which state is the company that founded X headquartered in?". Knowledge graphs store facts as **triples** and answer those questions by following edges. GraphRAG-style systems combine both.

Build an in-memory triple store with indexed queries, path search and entity resolution. Write your code in `src/index.ts`.

```bash
npm test -- 080
npm run test:solution -- 080
```

A triple is `(subject, predicate, object)`, for example `('Infosys', 'headquarteredIn', 'Bengaluru')`.

---

## L1 · Add and query triples

```ts
const g = new KnowledgeGraph();
g.add('Infosys', 'headquarteredIn', 'Bengaluru');
g.add('Bengaluru', 'locatedIn', 'Karnataka');
g.query({ o: 'Bengaluru' }); // [{ s: 'Infosys', p: 'headquarteredIn', o: 'Bengaluru' }]
```

- `add(s, p, o)` stores a triple and returns `true`, or returns `false` if it already exists. Any part that is empty or only whitespace throws `TypeError`.
- `has(s, p, o)` and `remove(s, p, o)` (returns whether something was removed).
- `size` is the number of distinct triples.
- `query(pattern)` takes `{ s?, p?, o? }`. Missing fields are wildcards. Returns matching triples **sorted by s, then p, then o**. Unknown values return `[]`.
- Every query shape must be a direct index lookup, not a scan over all triples (except the empty pattern). Hint: keep three indexes, `s → p → o`, `p → o → s` and `o → s → p`.

## L2 · Neighbours, 2-hop and path queries

- `neighbors(entity)`: every entity connected to it by an edge in **either** direction, sorted, unique, without the entity itself.
- `twoHop(start, p1, p2)`: every `o` such that `start -p1-> x -p2-> o` for some `x`. Sorted, unique.
- `findPaths(from, to, maxHops = 2)`: every **simple path** (no entity visited twice) from `from` to `to` that follows edges **in their direction** and has at most `maxHops` edges. Each path is an array of triples. Sort by path length, then by the path's triples in order (compare s, p, o as strings). `maxHops` must be 1, 2 or 3, otherwise `RangeError`. `from === to` gives `[]`.

## L3 · Entity resolution: merge aliases

Real extracted graphs say "Bengaluru" in one document and "Bangalore" in another. They're the same city.

- `resolve(name)` returns the canonical entity for a name. A name with no alias resolves to itself (exact match only). Registered aliases match **case-insensitively**, ignoring extra whitespace (`'  BANGALORE '` → `'Bengaluru'`).
- **Every** method that takes an entity (`add`, `has`, `remove`, `query`, L2 methods) resolves `s` and `o` first. Predicates are never resolved.
- `merge(keep, drop)` merges entity `drop` into `keep` (both are resolved first):
  - every triple with `drop` as subject or object is rewritten to use `keep`; duplicates collapse into one;
  - a rewritten triple whose subject and object become the same entity (for example `Bangalore sameAs Bengaluru`) is dropped;
  - `drop` (and `keep`) become aliases, so later lookups of either name find `keep`;
  - returns how many triples involved `drop`. If both resolve to the same entity, do nothing and return `0`.
- Merges chain: after `merge('B', 'A')` and `merge('C', 'B')`, `resolve('A')` is `'C'`.
- `addAlias(alias, canonical)` registers `alias` as a name for `resolve(canonical)`. If the alias is already an entity with triples, merge it into the canonical entity. If the alias is already registered for a **different** entity, throw an `Error` containing `"conflict"`.
- `aliasesOf(entity)` returns the registered names (original spelling, trimmed) that resolve to the entity, excluding the entity's own name, sorted.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
