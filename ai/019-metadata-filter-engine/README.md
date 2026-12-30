# 019 · Metadata Filter DSL

**Topic:** retrieval, filtering, safe query building · **Why it matters:** "search only English docs from 2023 that the user is allowed to see" is a metadata filter. Every vector database has a filter language, and getting it wrong leaks data or returns nothing.

Build a small filter language: evaluate it in memory, compile it once into a fast predicate, and translate it to a safe SQL `WHERE` clause for Postgres with pgvector. Write your code in `src/index.ts`.

```bash
npm test -- 019
npm run test:solution -- 019
```

---

## L1 · Parse and evaluate

```ts
const f: Filter = { and: [{ eq: ['lang', 'en'] }, { gt: ['year', 2020] }] };
evaluate(f, { lang: 'en', year: 2022 });   // true
evaluate({ in: ['lang', ['hi', 'en']] }, { lang: 'en' });   // true
```

A filter is an object with **exactly one** key:

| Filter | Meaning |
| --- | --- |
| `{ and: Filter[] }` | all must match. `{ and: [] }` is `true`. |
| `{ or: Filter[] }` | at least one must match. `{ or: [] }` is `false`. |
| `{ not: Filter }` | negation |
| `{ eq: [field, value] }`, `{ ne: [field, value] }` | strict equality (`===`) / inequality. No type coercion: `2022` ≠ `'2022'`. |
| `{ gt / gte / lt / lte: [field, value] }` | range comparison. Only number vs number or string vs string (alphabetical); any other combination is `false`. |
| `{ in: [field, values[]] }` | the field equals one of the values. An empty list matches nothing. |

- Values are strings, numbers or booleans. `field` is a key of the flat metadata object.
- **Missing field:** if the metadata value is `undefined` or `null`, **every** comparison (including `ne` and `in`) is `false`. So `not(eq(missing))` is `true`.
- Throw `FilterError` (given in the starter) for anything malformed:
  - an object with zero or several keys (message contains `"exactly one"`),
  - an unknown key (message contains `"unknown operator"`),
  - `and`/`or` without an array, a comparison that isn't a `[field, value]` pair, `in` without an array of values, a non-string field, or a value that isn't a string, number or boolean.

## L2 · Compile once, validate against a schema

`compile(filter, schema?): (meta) => boolean`

- Validate the **whole** tree when compiling, including branches that might never run, and build a predicate you can call on millions of documents without re-parsing.
- The predicate must not be affected by later changes to the filter object (copy what you need).
- With a `schema` (`Record<field, 'string' | 'number' | 'boolean'>`), also throw `FilterError` when:
  - a field isn't in the schema (message contains `"unknown field"`),
  - a range operator (`gt`, `gte`, `lt`, `lte`) is used on a boolean field or with a boolean value (message contains `"not supported"`; check this before the type check),
  - a value's type doesn't match the field type, including each value of `in` (message contains `"type mismatch"`).
- Without a schema, only the L1 structural checks apply.

## L3 · Translate to SQL for pgvector

Metadata lives in a JSONB column. `toSql(filter, schema, { column = 'metadata', startIndex = 1 }): { sql, params }`

- Validate exactly as `compile(filter, schema)` does.
- The field expression depends on its schema type:
  - string: `metadata->>'lang'`
  - number: `(metadata->>'year')::numeric`
  - boolean: `(metadata->>'draft')::boolean`
- Each comparison is `COALESCE(<expr> <op> $n, FALSE)` with `op` one of `=`, `<>`, `>`, `>=`, `<`, `<=`. `in` is `COALESCE(<expr> = ANY($n), FALSE)` with the **array** as one parameter. (The `COALESCE` makes a missing key `FALSE` instead of SQL `NULL`, so `NOT` behaves like L1.)
- `and` / `or` → `(a AND b AND ...)` / `(a OR b ...)` in brackets. Empty `and` → `TRUE`, empty `or` → `FALSE`. `not` → `(NOT a)`.
- Parameters are numbered `$startIndex`, `$startIndex + 1`, ... in the order they appear, and returned in `params`. **Values never appear in the SQL text.**
- Field names and the column name are written into the SQL, so they must match `/^[A-Za-z_][A-Za-z0-9_]*$/`, or throw `FilterError` with `"invalid field"` / `"invalid column"`.

```ts
toSql({ and: [{ eq: ['lang', 'en'] }, { gte: ['year', 2020] }] }, { lang: 'string', year: 'number' });
// sql:    "(COALESCE(metadata->>'lang' = $1, FALSE) AND COALESCE((metadata->>'year')::numeric >= $2, FALSE))"
// params: ['en', 2020]
```

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
