# 042 · SQL query builder: Solution and analysis

## Why interviewers ask this

- **It's a security question in disguise.** SQL injection is still one of the most common serious bugs in web apps. The interviewer wants to see that you never paste values into SQL text, and that you know identifiers (table and column names) need a different kind of protection than values.
- **It tests API design.** A fluent, chainable API (`select().where().orderBy()`) has to be pleasant to use and hard to misuse. Small choices matter: what does an empty `IN` list do? What about `= null`? Should `UPDATE` without `WHERE` be allowed?
- **It's real code you will maintain.** Knex, Kysely, Drizzle, jOOQ, SQLAlchemy Core and Prisma's internals all do this. Many companies also have a thin home-grown layer on top of `pg` or `mysql2`. When a report query is slow or wrong, you'll be reading this kind of code.

**At SDE-2 level, they expect you to:** produce correct parameterised SQL for L1 quickly, structure the code so groups and joins slot in without rewrites (a recursive renderer, a shared parameter collector), and explain clearly why each hardening rule exists.

## The key idea

Keep **two outputs** apart the whole time: the SQL text, and an ordered array of values. Whenever you'd write a value, append it to the array and write its placeholder instead.

```
.where('age', '>=', 18).where('country', '=', 'IN')

params collector:   []  ──add(18)──►  [18]  ──add('IN')──►  [18, 'IN']
returns:                 "$1"                  "$2"

text:  WHERE "age" >= $1 AND "country" = $2
```

The database receives the text and the values separately. It parses the text first, so a value like `x'; DROP TABLE users; --` is only ever treated as a string, never as SQL.

Identifiers can't be parameters (you can't write `SELECT $1 FROM $2`), so they need **quoting**: wrap them in double quotes and double any quote inside. Then `id" FROM secrets; --` becomes the single, harmless (and non-existent) column name `"id"" FROM secrets; --"`.

Nested conditions form a tree, so render them recursively:

```
AND (top level)
├── in_stock = true                     → "in_stock" = $1
└── OR                                  → ( ... OR ... )
    ├── category = 'books'              → "category" = $2
    └── AND                             → ( ... AND ... )
        ├── price < 500                 → "price" < $3
        └── rating >= 4                 → "rating" >= $4
```

Because the renderer walks the tree left to right and adds parameters as it goes, the `$n` numbers always match the order of the values.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | select, where, orderBy, limit/offset | A builder that stores the parts and only renders in `toSQL()`. One `Params` object numbers the placeholders. `IS NULL` for null comparisons. |
| L2 | joins, `IN`, nested AND/OR | Conditions become a tree type. One recursive `renderCondition`. Empty `IN` becomes `1 = 0`. |
| L3 | insert, update, hardening | A shared `WhereBuilder` base class. Validation of operators, directions, identifiers and values. Refuse `UPDATE` without `WHERE`. |

### Why render lazily in `toSQL()`?

If `where()` rendered text immediately, adding a join later would need the parameters renumbered, and SET parameters in an update must come before WHERE parameters even though you might call `where()` first. Storing structured parts and rendering once, in a fixed clause order, avoids all of that.

### Why `IS NULL`?

In SQL, `col = NULL` is never true (it evaluates to unknown). Developers write `where('deleted_at', '=', null)` expecting soft-deleted rows to be filtered, and silently get zero rows. Translating to `IS NULL` makes the builder do what the caller meant. Using `null` with `<` has no sensible meaning, so it throws.

### Why is LIMIT inlined but values aren't?

`limit` is validated as a non-negative integer when it's set, so there's nothing it could inject. Inlining keeps the SQL readable and matches what Knex does. Parameterising it would also be correct. The key point is that you only inline after validating.

### Why refuse `UPDATE` without `WHERE`?

A missing `where` usually means a bug, such as a filter variable that was `undefined` and skipped. The result is every row in the table being changed. Some teams add the same rule to their database proxy or ORM. A real builder would offer an explicit escape hatch like `.allRows()` for the rare intentional case.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
class Params {
  readonly values: Param[] = [];
  add(v: Param): string {
    if (v === undefined) throw new Error('undefined is not a valid parameter value');
    this.values.push(v);
    return `$${this.values.length}`;
  }
}

export function quoteIdent(name: string): string {
  if (typeof name !== 'string' || name.length === 0) throw new Error('invalid identifier: empty');
  if (name === '*') return '*';
  return name.split('.').map((part) => {
    if (part.length === 0 || part.includes('\0')) throw new Error(`invalid identifier: ${JSON.stringify(name)}`);
    if (part === '*') return '*';
    return `"${part.replace(/"/g, '""')}"`;
  }).join('.');
}

function renderCondition(c: Condition, p: Params): string {
  if ('and' in c || 'or' in c) {
    const isAnd = 'and' in c;
    const list = isAnd ? c.and : c.or;
    if (list.length === 0) return isAnd ? '1 = 1' : '1 = 0';
    if (list.length === 1) return renderCondition(list[0]!, p);
    return `(${list.map((x) => renderCondition(x, p)).join(isAnd ? ' AND ' : ' OR ')})`;
  }
  const col = quoteIdent(c.column);
  if ('in' in c) {
    if (c.in.length === 0) return '1 = 0';
    return `${col} IN (${c.in.map((v) => p.add(v)).join(', ')})`;
  }
  if (!OPS.has(c.op)) throw new Error(`invalid operator: ${String(c.op)}`);
  if (c.value === null) {
    if (c.op === '=') return `${col} IS NULL`;
    if (c.op === '!=') return `${col} IS NOT NULL`;
    throw new Error(`cannot compare null with ${c.op}`);
  }
  return `${col} ${c.op} ${p.add(c.value)}`;
}
```

The update builder adds SET parameters first and then renders the WHERE clause with the same `Params` object, so numbering is continuous:

```ts
const p = new Params();
const sets = columns.map((c) => `${quoteIdent(c)} = ${p.add(this.set[c]!)}`).join(', ');
let sql = `UPDATE ${quoteIdent(this.table)} SET ${sets}` + renderWhere(this.wheres, p);
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| Builder methods (`where`, `join`, ...) | O(1) | They only push to arrays. |
| `toSQL()` | O(n) | n = total number of columns, conditions and values. Each is visited once. |
| Space | O(n) | The stored parts plus the output string and params. |

## Common mistakes

1. **String concatenation of values**: `` `WHERE name = '${name}'` ``. This is the classic injection bug. Escaping quotes by hand is not enough either (encodings, backslashes, and different dialects all break it).
2. **Trying to parameterise identifiers.** `SELECT $1 FROM users` selects a constant string, and `FROM $1` is a syntax error. Identifiers need quoting or an allow-list.
3. **Placeholder numbers out of order.** Rendering WHERE before SET in an update, or rendering groups depth-first in a different order than the text, gives `$2` the value meant for `$1`. Tests pass on simple queries and fail on nested ones.
4. **`= NULL`**, which never matches anything.
5. **`IN ()` for an empty list**, which is a syntax error in Postgres and MySQL. It usually appears in production when a filter list comes back empty.
6. **Missing parentheses around OR groups.** `a AND b OR c` means `(a AND b) OR c`, so a forgotten pair of brackets silently widens a query, which can leak other users' data.
7. **Passing `undefined` through.** Drivers handle it differently. Some turn it into `NULL`, some throw, and some drop the condition. Fail loudly instead.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| basic select with quoted identifiers | The output format and default `*`. |
| numbered placeholders joined with AND | The core idea: values go into `params`, not text. |
| ORDER BY, LIMIT, OFFSET order | Clause order is fixed regardless of call order. |
| IS NULL / IS NOT NULL | Mistake 4. |
| invalid limit/offset | Inlined numbers must be validated. |
| INNER and LEFT joins | Dotted identifiers and join order. |
| IN with one placeholder per value | Parameter numbering continues across conditions. |
| empty IN list | Mistake 5. |
| nested groups | Parentheses (mistake 6) and left-to-right numbering (mistake 3). |
| single-child and empty groups | Edge cases of the recursive renderer. |
| multi-row insert with RETURNING | Columns follow the first row even when later rows list keys in a different order. |
| mismatched/empty insert | Catches silently inserting `NULL`s into the wrong columns. |
| update param order | SET params before WHERE params. |
| refuses UPDATE without WHERE | The "update every row" accident. |
| hostile values and identifiers | Injection through both channels. |
| unknown operators, directions, undefined | Anything that ends up in the text must be on an allow-list. |

## How to test

```bash
cd practice/sde
npm test -- 042
npx vitest 042                  # watch mode
npx vitest run 042 -t "L2"      # one level
npm run test:solution -- 042
```

## Follow-up questions to expect

- **"How would you support MySQL as well as Postgres?"** Put dialect differences behind a small interface: placeholder style (`?` vs `$1`), identifier quote character (backtick vs double quote), and `RETURNING` support. The builder produces a neutral tree and the dialect renders it. Knex and Kysely work this way.
- **"How do you make the API type-safe?"** Give the builder a schema type parameter, so `select('users', ['nmae'])` is a compile error. Kysely and Drizzle do this with mapped and template literal types. It catches typos before the query reaches the database.
- **"Users can sort by any column from the UI. Is quoting enough?"** Quoting prevents injection, but it still lets users sort by columns they shouldn't see, or by unindexed columns that make the query slow. Map UI values to an allow-list of known columns instead.
- **"What about very large IN lists?"** Postgres allows at most 65,535 parameters per statement. For big lists, use `= ANY($1)` with a single array parameter, a temporary table, or batch the query.
- **"Why not always use an ORM?"** ORMs are convenient for simple CRUD but can hide N+1 queries and make complex reports awkward. A query builder keeps you close to SQL while still handling parameters and composition. Many teams use both.
- **"How would you log these queries safely?"** Log the text and the parameter count, or redact parameter values. Parameters often contain emails, phone numbers or tokens, which shouldn't end up in logs.
