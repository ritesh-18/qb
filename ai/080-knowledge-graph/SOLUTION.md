# 080 · Knowledge Graph Triples: Solution and analysis

## Why interviewers ask this

- **Graphs are back in AI stacks.** Microsoft's GraphRAG, LlamaIndex's knowledge-graph index, and Neo4j's LLM integrations all extract `(subject, predicate, object)` triples from documents with an LLM and then query them. Multi-hop questions ("which state is the company that owns X based in?") are where plain vector search struggles and graphs help.
- **It's a classic data-structure design question:** choose indexes so every query shape is fast, and keep them consistent on insert, delete and merge.
- **Entity resolution is the real-world hard part.** LLM extraction produces "Bengaluru", "Bangalore" and "Bengaluru City" for one city. Without merging, the graph is fragmented and multi-hop queries miss answers.

**What they expect from a 2-year AI engineer:** a correct triple store with sensible indexes (L1), BFS/DFS path queries with cycle handling (L2), and an alias/merge design built on union-find that keeps the indexes consistent (L3). Mention that production systems use a graph database (Neo4j, Amazon Neptune) or an RDF store with SPARQL, and that LLM-extracted triples need confidence scores and provenance.

## The key idea

**Three indexes, one per "first bound field".**

```
spo: Infosys ─ headquarteredIn ─▶ {Bengaluru}        query { s }      or { s, p } or { s, p, o }
pos: headquarteredIn ─ Bengaluru ─▶ {Infosys, Wipro} query { p }      or { p, o }
osp: Bengaluru ─ Infosys ─▶ {headquarteredIn}        query { o }      or { s, o }
```

Any pattern is answered by starting from whichever field is bound and filtering the (small) rest. This is the same idea RDF stores like Hexastore use, with three of the six possible orders.

**Entity resolution is union-find on names.**

```
merge(Bengaluru, Bangalore)   parent[Bangalore] = Bengaluru
merge(Urban, Bengaluru)       parent[Bengaluru] = Urban
resolve("bangalore") → alias → Bangalore → Bengaluru → Urban
```

`resolve` runs on every input name, so callers never need to know which spelling is canonical.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Triples and pattern queries | `spo`, `pos`, `osp` nested maps of sets. `add` returns whether it was new. Empty levels are deleted on remove. |
| L2 | Neighbours, 2-hop, paths | Neighbours use `spo` (out) and `osp` (in). Paths are a depth-limited DFS with a `seen` set, then sorted. |
| L3 | Aliases and merges | Normalised alias map + union-find with path compression. Merges rewrite triples through the private raw add/remove, dropping self-loops. |

### Why `add` returns a boolean
LLM extraction produces the same fact many times. Knowing whether a triple was new lets you count support ("this fact appeared in 7 documents") in a separate map, which is a cheap confidence signal.

### Why paths follow edge direction
`Infosys headquarteredIn Bengaluru` doesn't mean `Bengaluru headquarteredIn Infosys`. Following edges backwards gives wrong answers. If you need both directions, add explicit inverse predicates (`hqOf`) or search both ways on purpose.

### Why limit hops
The number of paths grows exponentially with depth. In a real graph with popular "hub" entities (India, Google), a 4-hop search explodes. Interviewers like hearing "cap the depth and the fan-out".

### Why self-loops are dropped on merge
Extracted graphs often contain `Bangalore sameAs Bengaluru`. After the merge it would become `Bengaluru sameAs Bengaluru`, which is noise. Only loops **created by the merge** are dropped.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
query(pattern: Pattern = {}): Triple[] {
  const s = pattern.s === undefined ? undefined : this.resolve(pattern.s);
  const o = pattern.o === undefined ? undefined : this.resolve(pattern.o);
  const p = pattern.p;
  const out: Triple[] = [];
  if (s !== undefined) {                 // spo
    for (const [pp, objs] of this.spo.get(s) ?? []) {
      if (p !== undefined && pp !== p) continue;
      for (const oo of objs) if (o === undefined || oo === o) out.push({ s, p: pp, o: oo });
    }
  } else if (o !== undefined) {          // osp
    ...
  } else if (p !== undefined) {          // pos
    ...
  } else { /* full scan */ }
  return out.sort(byTriple);
}

merge(keep: string, drop: string): number {
  const k = this.resolve(keep), d = this.resolve(drop);
  if (k === d) return 0;
  const touched = /* unique triples from query({ s: d }) and query({ o: d }) */;
  for (const t of touched.values()) this.removeRaw(t.s, t.p, t.o);
  for (const t of touched.values()) {
    const s = t.s === d ? k : t.s;
    const o = t.o === d ? k : t.o;
    if (s === o) continue;
    this.addRaw(s, t.p, o);               // addRaw dedupes
  }
  this.parent.set(d, k);
  this.registerAlias(k, k);
  this.registerAlias(d, k);
  return touched.size;
}
```

Two details matter. First, collect the triples **before** changing the indexes; changing a map while iterating it skips entries. Second, a triple like `(Bangalore, sameAs, Bangalore)` appears in both the subject and object query, so dedupe the collected list.

## Complexity

- `add`, `has`, `remove`: O(1) average (three map/set operations each).
- `query`: O(matches + log) for the bound lookups, plus O(m log m) to sort m results. Empty pattern: O(n log n).
- `neighbors`: O(degree). `twoHop`: O(out-degree × out-degree of middles).
- `findPaths`: O(b^h) for branching factor b and h hops. This is why h ≤ 3.
- `resolve`: nearly O(1) with path compression.
- `merge`: O(degree of `drop`).
- Memory: three copies of the index, O(3n).

## Common mistakes

1. **One index only** (`s → p → o`), so "who is headquartered in Bengaluru?" scans everything.
2. **Forgetting one of the three indexes on remove,** which leaves ghost triples in some query shapes.
3. **Leaving empty maps behind,** so `neighbors` and "entity exists" checks see entities that have no triples any more.
4. **No cycle check in path search.** `A locatedIn B`, `B contains A` loops until maxHops.
5. **Rewriting triples while iterating the index during a merge.**
6. **Resolving predicates.** "locatedIn" and "LocatedIn" may be a data-quality issue, but predicate merging is a schema decision, not entity resolution.
7. **Auto-merging on fuzzy string similarity alone.** "Paris, France" and "Paris, Texas" look alike. Use context (types, neighbours) and keep merges reversible or reviewable.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| add once, `has` | Dedupe and membership. |
| every pattern shape, sorted | All three indexes are used and agree. |
| unknown values | Empty results, not crashes. |
| remove keeps indexes consistent | All three indexes are updated. |
| empty parts rejected | Input validation. |
| neighbours both directions | `spo` + `osp`. |
| twoHop, with dedupe | Multi-hop question answering. |
| findPaths shortest first, maxHops | Depth limit and ordering. |
| direction, cycles, validation | No backwards edges, no loops. |
| merge rewrites triples | Facts move to the kept entity and multi-hop works across spellings. |
| old names resolve, case-insensitively | Aliases apply to reads and writes. |
| dedupe and self-loops | Merges leave a clean graph. |
| addAlias merges existing facts | One API for "these are the same". |
| alias chains | Union-find with several merges. |
| alias conflicts | A name can't silently point to two entities. |

## How to test

```bash
cd practice/ai
npm test -- 080
npx vitest 080                  # watch mode
npx vitest run 080 -t "L2"      # one level
npm run test:solution -- 080
```

## Follow-up questions to expect

- **"How do you build the graph from documents?"** Ask an LLM to extract triples with a fixed list of allowed predicates and a JSON schema (question 028), normalise entity names, resolve them against existing entities, and store the source chunk id with each triple for citations.
- **"How does GraphRAG answer a question?"** Find the entities in the question (question 081 is a simple version), look them up in the graph, expand 1–2 hops, turn the subgraph into text, and give it to the model alongside normal vector-search results.
- **"How would you resolve entities at scale?"** Block candidates cheaply (same first letters, same type, embedding nearest neighbours), then score pairs using name similarity, shared neighbours and types, and merge above a threshold, with human review for the uncertain middle.
- **"Can you undo a bad merge?"** Not with this design, because the rewritten triples forget where they came from. Keep the original extracted triples and their provenance, and treat the merged graph as a view you can rebuild.
- **"When is a graph worse than vector search?"** For open-ended or fuzzy questions, and when extraction quality is poor. Graphs are precise but brittle. Most production systems use both.
