# 042 · SQL query builder

**Topic:** databases, API design, security · **Asked at:** backend rounds at Razorpay, Atlassian, Zomato, Postman, and any team that maintains an internal data-access layer

Build a small, chainable SQL builder (like Knex or Kysely) that turns method calls into a SQL string plus a separate list of parameter values. Values never go into the SQL text. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 042                # your code
npm run test:solution -- 042   # the reference solution
```

Output conventions used by every level:

- Placeholders are Postgres style: `$1`, `$2`, ... numbered in the order they appear in the text, left to right.
- Every identifier (table or column) goes through `quoteIdent`, which wraps it in double quotes. A dotted name is split: `users.id` becomes `"users"."id"`. A bare `*` stays `*`.
- Parts are joined with single spaces, exactly as in the examples.

---

## L1 · select, where, orderBy, limit

```ts
const q = select('users', ['id', 'name'])
  .where('age', '>=', 18)
  .where('country', '=', 'IN')
  .orderBy('name')
  .limit(10)
  .toSQL();
// q.text   === 'SELECT "id", "name" FROM "users" WHERE "age" >= $1 AND "country" = $2 ORDER BY "name" ASC LIMIT 10'
// q.params === [18, 'IN']
```

- `select(table, columns = ['*'])` returns a `SelectBuilder`. All builder methods return `this` so they chain.
- `where(column, op, value)`: `op` is one of `=`, `!=`, `<`, `<=`, `>`, `>=`, `LIKE`. Several `where` calls are joined with `AND`.
- A `null` value with `=` becomes `"col" IS NULL`; with `!=` it becomes `"col" IS NOT NULL`. Neither adds a parameter.
- `orderBy(column, dir = 'ASC')` can be called many times: `ORDER BY "a" DESC, "b" ASC`.
- `limit(n)` and `offset(n)` take a non-negative integer, otherwise they throw a `RangeError` immediately. They're written into the SQL as plain numbers: `LIMIT 10 OFFSET 20`.
- `toSQL()` returns `{ text, params }`. The order of clauses is: `SELECT ... FROM ... [JOIN ...] [WHERE ...] [ORDER BY ...] [LIMIT n] [OFFSET n]`.
- `quoteIdent(name)` is exported too.

## L2 · joins, IN, nested AND/OR

- `join(table, leftColumn, rightColumn, type = 'INNER')`, where `type` is `'INNER'` or `'LEFT'`, produces `INNER JOIN "orders" ON "users"."id" = "orders"."user_id"`. Joins appear in the order they were added.
- `whereIn(column, values)` produces `"id" IN ($1, $2, $3)`. An **empty** list produces `1 = 0` (it matches nothing), because `IN ()` is a syntax error.
- `where(condition)` also accepts a condition object:
  ```ts
  type Condition =
    | { column: string; op: Op; value: Param }
    | { column: string; in: Param[] }
    | { and: Condition[] }
    | { or: Condition[] };
  ```
- Rendering rules for groups:
  - A group with two or more children is wrapped in parentheses: `("a" = $1 OR "b" = $2)`.
  - A group with one child renders as that child, with no parentheses.
  - An empty `and` renders as `1 = 1`; an empty `or` renders as `1 = 0`.
  - The top-level list of `where` calls is joined with `AND` and is not wrapped.

## L3 · insert, update, and injection safety

- `insert(table, rowOrRows)` returns an `InsertBuilder`. Columns come from the **first row's** key order. Every row must have exactly the same set of keys (order may differ), otherwise `toSQL()` throws an `Error` whose message contains `columns`. No rows, or a row with no keys, also throws (messages contain `row` / `column`).
  `INSERT INTO "users" ("name", "email") VALUES ($1, $2), ($3, $4) RETURNING "id"`
- `update(table, set)` returns an `UpdateBuilder` with `where`, `whereIn` and `returning`. SET parameters are numbered before WHERE parameters.
  `UPDATE "users" SET "name" = $1, "age" = $2 WHERE "id" = $3`
  - An update with **no** `where` throws an `Error` containing `WHERE` from `toSQL()`. An empty `set` throws an error containing `column`.
- `returning(columns)` adds ` RETURNING "id", ...` to inserts and updates.
- Hardening, all checked by `toSQL()` (or earlier):
  - `quoteIdent` doubles any `"` inside a name (`we"ird` → `"we""ird"`), and throws an `Error` containing `identifier` for an empty name, an empty dotted part (`a..b`), or a name containing a NUL character.
  - An operator outside the allowed list throws an `Error` containing `operator`.
  - An `orderBy` direction other than `ASC`/`DESC` throws an `Error` containing `direction`.
  - An `undefined` value throws an `Error` containing `undefined`. `null` with an operator other than `=` / `!=` throws an `Error` containing `null`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
