import { describe, it, expect } from 'vitest';
import { assertSelectOnly, enforcePolicy, injectTenantFilter, SqlGuardError, type Policy } from '../src/index';

/** Returns the guard code, 'OK' if nothing was thrown, or 'OTHER:<message>' for any other error. */
function codeOf(fn: () => unknown): string {
  try {
    fn();
    return 'OK';
  } catch (e) {
    return e instanceof SqlGuardError ? e.code : `OTHER:${(e as Error).message}`;
  }
}

const policy: Policy = {
  tables: {
    orders: ['id', 'user_id', 'total', 'status', 'created_at'],
    users: ['id', 'name', 'country'],
  },
  maxLimit: 100,
};

describe('L1 · SELECT-only', () => {
  it('accepts plain SELECT and WITH queries, with an optional trailing semicolon', () => {
    expect(codeOf(() => assertSelectOnly('SELECT id FROM orders'))).toBe('OK');
    expect(codeOf(() => assertSelectOnly('  select count(*) from orders ;  '))).toBe('OK');
    expect(codeOf(() => assertSelectOnly('WITH t AS (SELECT id FROM orders) SELECT id FROM t'))).toBe('OK');
  });

  it('rejects statements that are not SELECT', () => {
    expect(codeOf(() => assertSelectOnly('DELETE FROM orders'))).toBe('NOT_SELECT');
    expect(codeOf(() => assertSelectOnly('UPDATE users SET name = 1'))).toBe('NOT_SELECT');
    expect(codeOf(() => assertSelectOnly(''))).toBe('NOT_SELECT');
  });

  it('rejects a second statement after a semicolon', () => {
    expect(codeOf(() => assertSelectOnly('SELECT 1; DROP TABLE users'))).toBe('MULTI_STATEMENT');
  });

  it('rejects write keywords hidden inside a SELECT or CTE', () => {
    expect(codeOf(() => assertSelectOnly('WITH d AS (DELETE FROM orders RETURNING id) SELECT id FROM d'))).toBe('FORBIDDEN_KEYWORD');
    expect(codeOf(() => assertSelectOnly('SELECT id INTO backup FROM orders'))).toBe('FORBIDDEN_KEYWORD');
  });

  it('ignores keywords and semicolons inside string literals, and whole-word matches only', () => {
    expect(codeOf(() => assertSelectOnly("SELECT id FROM orders WHERE status = 'drop; delete'"))).toBe('OK');
    expect(codeOf(() => assertSelectOnly("SELECT updated_at, 'it''s' FROM orders"))).toBe('OK');
  });

  it('rejects comments and unterminated strings', () => {
    expect(codeOf(() => assertSelectOnly('SELECT id FROM orders -- ; DROP TABLE x'))).toBe('COMMENT');
    expect(codeOf(() => assertSelectOnly('SELECT /* hi */ 1'))).toBe('COMMENT');
    expect(codeOf(() => assertSelectOnly("SELECT 'oops FROM orders"))).toBe('PARSE');
  });
});

describe('L2 · allowed tables, columns and LIMIT', () => {
  it('appends a LIMIT when there is none and drops the trailing semicolon', () => {
    expect(enforcePolicy("SELECT id, total FROM orders WHERE status = 'paid';", policy))
      .toBe("SELECT id, total FROM orders WHERE status = 'paid' LIMIT 100");
  });

  it('caps a LIMIT that is too large and keeps a small one', () => {
    expect(enforcePolicy('SELECT id FROM orders LIMIT 5000', policy)).toBe('SELECT id FROM orders LIMIT 100');
    expect(enforcePolicy('SELECT id FROM orders LIMIT 10 OFFSET 20', policy)).toBe('SELECT id FROM orders LIMIT 10 OFFSET 20');
    expect(enforcePolicy('SELECT id FROM orders LIMIT ALL', policy)).toBe('SELECT id FROM orders LIMIT 100');
  });

  it('only the top-level LIMIT counts', () => {
    const sql = 'SELECT id FROM users WHERE id IN (SELECT user_id FROM orders LIMIT 5)';
    expect(enforcePolicy(sql, policy)).toBe(`${sql} LIMIT 100`);
  });

  it('rejects tables that are not allowed, including schema-qualified ones', () => {
    expect(codeOf(() => enforcePolicy('SELECT id FROM payments', policy))).toBe('TABLE_NOT_ALLOWED');
    expect(codeOf(() => enforcePolicy('SELECT usename FROM pg_catalog.pg_user', policy))).toBe('TABLE_NOT_ALLOWED');
    expect(codeOf(() => enforcePolicy('SELECT o.id FROM orders o JOIN secrets s ON s.id = o.id', policy))).toBe('TABLE_NOT_ALLOWED');
  });

  it('rejects columns that are not allowed, qualified or not, and SELECT *', () => {
    expect(codeOf(() => enforcePolicy('SELECT email FROM users', policy))).toBe('COLUMN_NOT_ALLOWED');
    expect(codeOf(() => enforcePolicy('SELECT u.name FROM users u WHERE u.password = 1', policy))).toBe('COLUMN_NOT_ALLOWED');
    expect(codeOf(() => enforcePolicy('SELECT * FROM users', policy))).toBe('COLUMN_NOT_ALLOWED');
    expect(codeOf(() => enforcePolicy('SELECT u.* FROM users u', policy))).toBe('COLUMN_NOT_ALLOWED');
    // a column of another table is not visible just because it exists
    expect(codeOf(() => enforcePolicy('SELECT total FROM users', policy))).toBe('COLUMN_NOT_ALLOWED');
  });

  it('allows aliases, functions, joins and COUNT(*)', () => {
    const sql =
      'SELECT u.country, COUNT(*) AS n, SUM(o.total) AS revenue FROM orders AS o JOIN users u ON u.id = o.user_id ' +
      'GROUP BY u.country ORDER BY revenue DESC LIMIT 10';
    expect(enforcePolicy(sql, policy)).toBe(sql);
  });

  it('rejects WITH queries at this level and a bad maxLimit', () => {
    expect(codeOf(() => enforcePolicy('WITH t AS (SELECT id FROM orders) SELECT id FROM t', policy))).toBe('UNSUPPORTED');
    expect(codeOf(() => enforcePolicy('SELECT id FROM orders', { ...policy, maxLimit: 0 }))).toMatch(/OTHER:.*maxLimit/);
  });
});

describe('L3 · tenant filter injection', () => {
  const scope = { column: 'tenant_id', tenantId: 'acme' };

  it('wraps every scoped table and passes the tenant id as a parameter', () => {
    const out = injectTenantFilter('SELECT id, total FROM orders WHERE total > 5', policy, scope);
    expect(out.sql).toBe('SELECT id, total FROM (SELECT * FROM orders WHERE tenant_id = $1) AS orders WHERE total > 5 LIMIT 100');
    expect(out.params).toEqual(['acme']);
  });

  it('stays correct with OR in the WHERE clause and with joins and aliases', () => {
    const out = injectTenantFilter(
      "SELECT o.id FROM orders o JOIN users AS u ON u.id = o.user_id WHERE o.total > 5 OR u.name = 'x'",
      policy,
      scope,
    );
    expect(out.sql).toBe(
      'SELECT o.id FROM (SELECT * FROM orders WHERE tenant_id = $1) AS o ' +
        "JOIN (SELECT * FROM users WHERE tenant_id = $1) AS u ON u.id = o.user_id WHERE o.total > 5 OR u.name = 'x' LIMIT 100",
    );
  });

  it('filters tables inside subqueries too', () => {
    const out = injectTenantFilter("SELECT id FROM orders WHERE user_id IN (SELECT id FROM users WHERE country = 'IN')", policy, scope);
    expect(out.sql.match(/tenant_id = \$1/g)).toHaveLength(2);
  });

  it('never puts the tenant id into the SQL text', () => {
    const evil = { column: 'tenant_id', tenantId: "x' OR '1'='1" };
    const out = injectTenantFilter('SELECT id FROM orders', policy, evil);
    expect(out.sql).not.toContain("'1'='1");
    expect(out.params).toEqual(["x' OR '1'='1"]);
  });

  it('only wraps the tables listed in scope.tables', () => {
    const out = injectTenantFilter('SELECT o.id, u.name FROM orders o JOIN users u ON u.id = o.user_id', policy, {
      ...scope,
      tables: ['orders'],
    });
    expect(out.sql).toContain('(SELECT * FROM orders WHERE tenant_id = $1) AS o');
    expect(out.sql).toContain('JOIN users u ON');
  });

  it('rejects placeholders in generated SQL and a bad tenant column', () => {
    expect(codeOf(() => injectTenantFilter('SELECT id FROM orders WHERE id = $1', policy, scope))).toBe('PARAM');
    expect(codeOf(() => injectTenantFilter('SELECT id FROM orders', policy, { column: 'x; drop', tenantId: 'a' }))).toMatch(/OTHER:.*column/);
  });

  it('still applies every L1 and L2 rule', () => {
    expect(codeOf(() => injectTenantFilter('SELECT email FROM users', policy, scope))).toBe('COLUMN_NOT_ALLOWED');
    expect(codeOf(() => injectTenantFilter('SELECT 1; DELETE FROM users', policy, scope))).toBe('MULTI_STATEMENT');
  });
});
