# 083 · Text-to-SQL Guard

**Topic:** text-to-SQL safety · **Why it matters:** when an LLM writes SQL from a user's question, that SQL is untrusted input. One prompt injection can turn "show my orders" into `DROP TABLE` or into another customer's data.

Build a guard that sits between the model and the database. It checks generated SQL, enforces an allow-list and a row limit, and adds a tenant filter safely. There is no real parser and no database: you write a small tokenizer and reason over tokens. Write your code in `src/index.ts`.

```bash
npm test -- 083
npm run test:solution -- 083
```

Every rejection throws `SqlGuardError` with a `code` (see `GuardCode` in the starter). Tests check the code.

---

## L1 · Validate that the SQL is SELECT-only

```ts
assertSelectOnly('SELECT id FROM orders');          // ok
assertSelectOnly('SELECT 1; DROP TABLE users');     // SqlGuardError, code 'MULTI_STATEMENT'
```

`assertSelectOnly(sql: string): void`. Tokenize first, so that text inside quotes is never mistaken for SQL:

- **Tokens:** whitespace is skipped. `'...'` is a string literal, where `''` inside means one quote. `"..."` is a quoted identifier. Words are `[A-Za-z_][A-Za-z0-9_]*` and compare case-insensitively. Numbers are `\d+(\.\d+)?`. `$1` and `?` are placeholders. Anything else is punctuation.
- `--` or `/*` anywhere outside a string → `COMMENT`. An unterminated quote → `PARSE`.
- One trailing `;` is allowed. Any other `;` (outside strings) → `MULTI_STATEMENT`.
- The first token must be `SELECT` or `WITH`, otherwise `NOT_SELECT` (this includes an empty string).
- A word token equal to one of `INSERT UPDATE DELETE DROP ALTER CREATE TRUNCATE GRANT REVOKE MERGE EXEC EXECUTE CALL COPY ATTACH DETACH PRAGMA INTO VACUUM LOCK` → `FORBIDDEN_KEYWORD`. Whole words only: `updated_at` is fine.
- Check in this order: comments and parse errors, then multiple statements, then not-select, then forbidden keywords.

## L2 · Allowed tables and columns, LIMIT enforcement

`enforcePolicy(sql, policy): string`, where `policy = { tables: { orders: ['id', 'total', ...] }, maxLimit: 100 }`. It applies L1 first, then:

- `maxLimit` must be a positive integer, otherwise throw a `RangeError` mentioning `maxLimit`.
- The query must start with `SELECT`. `WITH` queries → `UNSUPPORTED` at this level.
- **Tables:** the name after each `FROM` or `JOIN` (and after commas in `FROM a, b`) must be a key of `policy.tables`, otherwise `TABLE_NOT_ALLOWED`. A schema-qualified name like `pg_catalog.pg_user` → `TABLE_NOT_ALLOWED`. A `(` after `FROM` is a subquery; its own `FROM` is checked. A table may have an alias: `orders o` or `orders AS o`.
- **Columns:** every other identifier must be an allowed column of a table that the query references, otherwise `COLUMN_NOT_ALLOWED`. These are not columns: keywords, function names (a word followed by `(`), table names and aliases, names right after `AS`, and a name right after `)` (a subquery alias). For `x.col`, `x` must be a referenced table or alias and `col` must be allowed for that table.
- `SELECT *`, `SELECT a, *` and `t.*` → `COLUMN_NOT_ALLOWED`. `COUNT(*)` is fine.
- **LIMIT** (top level only, ignoring LIMITs inside parentheses): no LIMIT → append ` LIMIT maxLimit`. `LIMIT n` with `n > maxLimit` or `LIMIT ALL` → replace with `maxLimit`. Anything else after LIMIT → `PARSE`.
- Return the original SQL text with only those edits, trimmed, without a trailing `;`.

## L3 · Row-level tenant filter, injected safely

`injectTenantFilter(sql, policy, { column, tenantId, tables? }): { sql, params }`

- Throws `SqlGuardError('PARAM')` if the SQL already contains a placeholder (`$1` or `?`). The model should write literals. Placeholders are ours.
- `column` must match `^[A-Za-z_][A-Za-z0-9_]*$` and `tenantId` must be a non-empty string, otherwise throw a plain `Error` (the column message must mention `column`).
- Apply all the L2 rules and the LIMIT edit.
- Replace **every** reference to a scoped table (at any depth, including joins and subqueries) with `(SELECT * FROM <table> WHERE <column> = $1) AS <alias>`. If the table had no alias, use the table name as the alias. Scoped tables are `tables` if given, otherwise every table in the policy.
- Return `params: [tenantId]`. The tenant id must **never** appear in the SQL text.

```ts
injectTenantFilter('SELECT id FROM orders WHERE total > 5', policy, { column: 'tenant_id', tenantId: 'acme' });
// { sql: 'SELECT id FROM (SELECT * FROM orders WHERE tenant_id = $1) AS orders WHERE total > 5 LIMIT 100',
//   params: ['acme'] }
```

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
