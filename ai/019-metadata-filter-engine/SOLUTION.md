# 019 · Metadata Filter DSL: Solution and analysis

## Why interviewers ask this

- **Every vector store has filters, and RAG depends on them.** Pinecone, Qdrant, Weaviate, Chroma and pgvector all let you restrict a similarity search by metadata: language, date, product, tenant, and especially **access control** ("only documents this user may see"). A bug here is a data leak, not just a bad answer.
- **It's a classic small-interpreter problem.** Parse a tree, validate it, evaluate it, and generate code from it. Interviewers use it to see recursion, discriminated unions, clean error handling and the "compile once, run many times" pattern.
- **The SQL level tests security basics.** Building SQL by string concatenation with user-influenced values is SQL injection. Knowing to use parameters, and that identifiers can't be parameters, is expected of any backend-capable AI engineer.

**What they expect from a 2-year AI engineer:** a correct evaluator with clear semantics for missing fields and types (L1), validation up front with good error messages and a reusable predicate (L2), and safe SQL generation that behaves exactly like the in-memory version (L3).

## The key idea

Parse **once** into a validated tree, then use the tree twice: to build closures, or to generate SQL.

```
{ and: [ { eq: ['lang','en'] }, { gt: ['year', 2020] } ] }
                    │ parse + validate (schema)
                    ▼
             and ──┬── cmp(eq, lang, 'en')
                   └── cmp(gt, year, 2020)
          ┌─────────┴──────────┐
 build closures            generate SQL
 m => m.lang === 'en'      (COALESCE(metadata->>'lang' = $1, FALSE)
   && m.year > 2020         AND COALESCE((metadata->>'year')::numeric > $2, FALSE))
                           params: ['en', 2020]
```

**Missing fields and three-valued logic.** In SQL, `NULL = 'x'` is `NULL`, and `NOT NULL` is still `NULL`, which `WHERE` treats as false. In JavaScript our comparison returns `false`, and `!false` is `true`. Without care, `not(eq(author, 'x'))` matches documents with no author in memory but not in Postgres. Wrapping each comparison in `COALESCE(..., FALSE)` makes SQL two-valued, so both engines agree.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Evaluate | Exactly one key per node. No type coercion. Missing → every comparison false. |
| L2 | Compile + schema | Validate the whole tree first, then build closures. Copy values so later mutation can't change behaviour. |
| L3 | SQL | Values as parameters. Identifiers whitelisted by regex. Casts from the schema. `COALESCE` to match L1 semantics. |

**Why no type coercion?** Metadata often arrives with mixed types (`year: "2021"` from a CSV, `year: 2021` from an API). Coercing silently makes `'10' > '9'` false (string compare) in one place and true (number compare) in another. Being strict, and validating against a schema, surfaces the data problem instead of hiding it.

**Why validate at compile time?** A filter like `or: [cheapCheck, { eq: ['typo_field', 1] }]` would only fail when the first branch is false, maybe weeks later in production. Validating the whole tree up front turns that into an immediate, clear error.

**Why can't field names be parameters?** SQL parameters can only stand in for **values**. The JSON key inside `metadata->>'lang'` is part of the query text. So field names must be whitelisted: by the schema, and by a strict identifier regex as a second line of defence.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

The normalised tree and the closure builder:

```ts
type Node =
  | { kind: 'and' | 'or'; children: Node[] }
  | { kind: 'not'; child: Node }
  | { kind: 'cmp'; op: CmpOp; field: string; value: Scalar }
  | { kind: 'in'; field: string; values: Scalar[] };

function build(n: Node): Predicate {
  switch (n.kind) {
    case 'and': { const cs = n.children.map(build); return (m) => cs.every((c) => c(m)); }
    case 'or':  { const cs = n.children.map(build); return (m) => cs.some((c) => c(m)); }
    case 'not': { const c = build(n.child); return (m) => !c(m); }
    case 'cmp': { const { op, field, value } = n; return (m) => cmp(op, m[field], value); }
    case 'in':  { const set = new Set<unknown>(n.values); /* ... */ return (m) => /* not missing */ set.has(m[n.field]); }
  }
}
```

SQL generation:

```ts
case 'cmp': return `COALESCE(${expr(n.field)} ${SQL_OP[n.op]} ${param(n.value)}, FALSE)`;
case 'in':  return `COALESCE(${expr(n.field)} = ANY(${param([...n.values])}), FALSE)`;
```

`evaluate` is just `build(parse(filter))(meta)`, so L1 and L2 share one implementation and can't drift apart.

## Complexity

Let `F` be the number of nodes in the filter.

- **parse/compile:** O(F) once.
- **predicate call:** O(F) per document in the worst case. `and`/`or` stop early. `in` is O(1) thanks to the `Set`.
- **toSql:** O(F).

The bigger performance question is in the database: filtering by a JSONB key needs an index (a GIN index on the column, or an expression index such as `((metadata->>'year')::numeric)`), or Postgres scans every row.

## Common mistakes

1. Building SQL with string interpolation of values: `... = '${value}'`. That's SQL injection.
2. Assuming field names are safe because "they come from our code". Filters often come from an API or from an LLM that writes filters from a user's question.
3. Ignoring `NULL` semantics, so `NOT` behaves differently in SQL and in memory.
4. Loose equality or coercion (`==`, `Number(x)`), which makes `'2022'` equal `2022` in one engine but not the other.
5. Validating lazily, so malformed branches only fail when reached.
6. Treating `{ eq: [...], gt: [...] }` (two keys) as an implicit `and`. It's ambiguous. Reject it and require an explicit `and`.
7. Forgetting the empty cases: `and: []` must be `TRUE`, `or: []` must be `FALSE`, `in` with `[]` matches nothing.
8. Comparing numbers stored as JSON text without a cast, which sorts `'10'` before `'9'`.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| comparison operators | Each operator on numbers, strings and booleans. |
| in, including empty | Set membership and the empty edge case. |
| and / or / not, empty groups | Boolean structure and identities. |
| missing field | The documented semantics, including under `not`. |
| no cross-type comparisons | No silent coercion. |
| malformed filters | Every structural error is a `FilterError` with a clear message. |
| reusable predicate | Compile once, call many times. |
| unknown field with/without schema | Schema validation is optional and strict when present. |
| type mismatch, including `in` | Values are checked against field types. |
| range on boolean | Operator/type compatibility. |
| unreachable branch still validated | Validation is eager. |
| mutation after compile | The predicate is self-contained. |
| 100k evaluations | Closures, not re-parsing. |
| SQL single comparison, casts, param order | Exact SQL contract. |
| in / or / not / empty | `ANY` with an array parameter, and empty groups as constants. |
| custom column and start index | Composing with other SQL (for example a vector `ORDER BY` that already uses `$1`). |
| injection attempts | Values stay in params; unsafe identifiers are refused. |
| schema validation in toSql | Same rules as compile. |

## How to test

```bash
cd practice/ai
npm test -- 019
npx vitest 019                  # watch mode
npx vitest run 019 -t "L2"      # one level
npm run test:solution -- 019
```

## Follow-up questions to expect

- **"How would the full pgvector query look?"** For example: `SELECT id FROM chunks WHERE <filter sql> ORDER BY embedding <=> $1 LIMIT 10`, with `startIndex: 2` so the query vector keeps `$1`. Mention that a very selective filter plus an approximate index (HNSW) can return fewer than 10 rows, because the index finds nearest neighbours first and the filter removes them afterwards. pgvector 0.8 added iterative index scans to help with this.
- **"Pre-filtering or post-filtering?"** Post-filtering (search, then drop non-matching results) is simple but can return too few results. Pre-filtering (restrict, then search) is exact but can be slow without index support. Qdrant, Weaviate and Pinecone build filtering into the index search. For access control, never rely on post-filtering a small k.
- **"How would you support array fields like `tags`?"** Add an operator such as `contains: ['tags', 'billing']`, evaluate it with `Array.isArray(v) && v.includes(x)`, and translate it to `metadata->'tags' ? $n` (the JSONB "key or element exists" operator), backed by a GIN index.
- **"An LLM writes these filters from the user's question. What can go wrong?"** It invents fields, uses wrong types, or drops a required filter. Validate against the schema, return the error to the LLM for one retry, and **always** add security filters (tenant, permissions) in code, outside anything the LLM controls.
- **"Why not just use Mongo-style syntax (`{ year: { $gt: 2020 } }`)?"** That works too and is what many vector databases use. The important parts are the same: one clear grammar, strict validation, defined missing-field behaviour, and a single parsed tree feeding every backend.
