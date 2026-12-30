# 083 · Text-to-SQL Guard: Solution and analysis

## Why interviewers ask this

- **Text-to-SQL is one of the most common "chat with your data" features**, in BI tools, internal analytics bots and customer dashboards. The model's SQL goes straight to a database, so it has to be treated like any other untrusted input.
- **It tests security thinking, not SQL trivia.** Can you see that a regex such as `/^select/i` is not enough? Do you know about stacked statements, comments, CTEs that write, `SELECT INTO`, and system catalogues? Do you know why the tenant id must be a bound parameter?
- **It's defence in depth.** The guard is one layer. The interviewer wants to hear the others too: a read-only database role, a statement timeout, row-level security in the database, and a replica instead of the primary.

**What they expect from a 2-year AI engineer:** a tokenizer-based SELECT-only check that is not fooled by strings or comments (L1), an allow-list with a row limit (L2), and a tenant filter that is correct for any WHERE clause and cannot be injected (L3). Then say clearly that in production you would use a real SQL parser (for example `pg-query` bindings or `sqlglot`) and database permissions, with this kind of check on top.

## The key idea

**Work on tokens, not on raw text.** Once the SQL is split into tokens, "`;` inside a string" and "`;` between statements" are different things, and so are the keyword `DELETE` and the column `deleted_at`.

```
SELECT id FROM orders WHERE status = 'drop; delete'
└word┘ └w┘ └word┘└word┘ └word┘└word┘ └p┘ └──string──┘   ← no ';' token, no DELETE word: safe
```

For the tenant filter, **wrap the table, don't edit the WHERE clause**:

```
naive:   ... WHERE total > 5 OR status = 'x' AND tenant_id = 'acme'
         AND binds tighter than OR, so "total > 5" rows from EVERY tenant leak.

wrapped: ... FROM (SELECT * FROM orders WHERE tenant_id = $1) AS orders WHERE total > 5 OR status = 'x'
         every row the query can see already belongs to the tenant, whatever the WHERE says.
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | SELECT-only | Tokenize with quote handling. Refuse comments. Deny-list of write keywords as whole words. |
| L2 | Allow-list and LIMIT | Find table references after FROM/JOIN. Every other identifier must be an allowed column. Refuse `*`. Splice edits into the original text. |
| L3 | Tenant filter | Wrap each scoped table in a filtered subquery, keep the alias, bind the tenant id as `$1`. Refuse model-written placeholders. |

### Why refuse comments instead of stripping them
Comments are a classic way to hide the rest of a statement from a naive check. Generated analytics queries almost never need them, so refusing is simpler and safer than getting stripping exactly right.

### Why an allow-list of columns
A deny-list ("not `password`") fails open: a new sensitive column added next month is exposed by default. An allow-list fails closed. Refusing `SELECT *` follows from that: you can't check columns you can't see.

### Why splice instead of re-printing tokens
Re-joining tokens with spaces changes `COUNT(*)` into `COUNT ( * )` and makes debugging harder. Keeping start and end offsets on each token and applying edits from the end backwards keeps the model's SQL readable, which matters when you log it or show it to the user.

### Why the tenant id is a parameter
If you build `WHERE tenant_id = '${tenantId}'` and the id ever contains a quote, you have SQL injection inside your own security filter. With `$1` the database treats the value as data. Postgres allows the same `$1` to appear many times, which is why one parameter covers every wrapped table.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function parseReadOnly(sql: string): Tok[] {
  const toks = tokenize(sql); // throws COMMENT / PARSE
  if (isP(toks[toks.length - 1], ';')) toks.pop();
  if (toks.some((t) => isP(t, ';'))) throw new SqlGuardError('MULTI_STATEMENT', 'only one statement is allowed');
  if (!isW(toks[0], 'select') && !isW(toks[0], 'with')) throw new SqlGuardError('NOT_SELECT', '...');
  const bad = toks.find((t) => t.kind === 'word' && FORBIDDEN.has(t.value));
  if (bad) throw new SqlGuardError('FORBIDDEN_KEYWORD', `keyword not allowed: ${bad.value.toUpperCase()}`);
  return toks;
}

// L3: one edit per scoped table reference, at any depth
edits.push({
  start: toks[r.from]!.start,
  end: toks[r.to]!.end,
  text: `(SELECT * FROM ${name} WHERE ${scope.column} = $1) AS ${alias}`,
});
return { sql: apply(sql, end, edits), params: [scope.tenantId] };
```

The column check walks every token once. It skips keywords, function names, table references and aliases. For `x.col` it looks up which table `x` stands for and checks `col` against that table's list.

## Complexity

With `n` characters and `t` tokens:

- Tokenizing: O(n).
- L1: O(t).
- L2: O(t) to find tables, aliases and LIMIT, plus O(t) for the column walk with set lookups.
- L3: O(t) plus O(n × e) to apply `e` edits with string slicing, which is tiny for real queries.
- Space: O(t).

## Common mistakes

1. Checking with a regex like `/^\s*select/i`. It passes `SELECT 1; DROP TABLE users` and `WITH x AS (DELETE ...) SELECT ...`.
2. Splitting on `;` without understanding quotes, which rejects valid queries or misses real second statements.
3. Matching keywords as substrings, so `updated_at` or `created_by` are rejected as `UPDATE` or `CREATE`.
4. Forgetting `SELECT ... INTO`, which creates a table in Postgres and SQL Server.
5. Adding the tenant condition with string concatenation, so an `OR` in the model's WHERE clause leaks other tenants' rows, or a quote in the tenant id breaks out.
6. Filtering only the first table and forgetting joins and subqueries.
7. Capping LIMIT inside a subquery but not the outer query, or treating `LIMIT ALL` as already safe.
8. Relying on the guard alone. Without a read-only role and a statement timeout, one slow cross join can still take the database down.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| accepts SELECT / WITH with trailing `;` | No false positives on normal queries. |
| rejects DELETE, UPDATE, empty | The statement type is checked. |
| `SELECT 1; DROP TABLE users` | Stacked statements are caught. |
| DELETE inside a CTE, SELECT INTO | Writes hidden inside a SELECT are caught. |
| keywords inside strings, `updated_at` | The tokenizer understands quotes and whole words. |
| comments, unterminated string | Hiding tricks and malformed SQL fail loudly. |
| appends / caps LIMIT, LIMIT ALL | Row limits are always enforced and text is preserved. |
| only top-level LIMIT counts | Paren depth is tracked. |
| disallowed and schema-qualified tables | Allow-list and system catalogue protection. |
| disallowed columns, `*`, `u.*`, a column of another table | Column allow-list per table. |
| aliases, functions, joins, COUNT(*) | Real analytics queries pass unchanged. |
| WITH unsupported, bad maxLimit | Clear limits of the L2 checker. |
| wrapped table with `$1` | The exact rewrite shape. |
| OR in WHERE, joins, aliases | Filter is correct regardless of the WHERE clause. |
| subqueries filtered | No unfiltered table at any depth. |
| tenant id with quotes | It never reaches the SQL text. |
| `scope.tables` | Shared lookup tables can be left unfiltered. |
| placeholders refused, bad column, L1/L2 still apply | The L3 entry point is not a bypass. |

## How to test

```bash
cd practice/ai
npm test -- 083
npx vitest 083                  # watch mode
npx vitest run 083 -t "L2"      # one level
npm run test:solution -- 083
```

## Follow-up questions to expect

- **"Is this guard enough?"** No. Use a database user that only has `SELECT` on the allowed views, run on a read replica, set `statement_timeout`, and turn on the database's own row-level security (Postgres RLS with `current_setting('app.tenant_id')`). The guard gives fast, friendly errors and blocks the obvious attacks. The database enforces the rules for real.
- **"Why not just use a proper parser?"** You should in production. A parser gives you a full syntax tree, so you can resolve every column to its table exactly, including CTEs, window functions and dialect quirks. The token approach here is what you can write in an interview and explain in full.
- **"How do you stop expensive queries?"** Run `EXPLAIN` first and reject plans above a cost threshold, enforce the LIMIT and a timeout, and allow-list functions as well as columns (block things like `pg_sleep`).
- **"What do you do when the guard rejects the model's SQL?"** Send the error code and message back to the model and let it retry once or twice. Clear errors such as "column not allowed: email" help the model fix the query. After that, tell the user what can't be answered.
- **"How do you give the model the schema?"** Put only the allowed tables and columns into the prompt, with descriptions and a few example queries. If the model never sees `password_hash`, it rarely tries to use it, and the guard catches it when it does.
