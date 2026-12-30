import { describe, it, expect } from 'vitest';
import { select, insert, update, quoteIdent, type Op } from '../src/index';

describe('L1 · select, where, orderBy, limit', () => {
  it('builds a basic select with quoted identifiers', () => {
    expect(select('users', ['id', 'name']).toSQL()).toEqual({
      text: 'SELECT "id", "name" FROM "users"',
      params: [],
    });
    expect(select('users').toSQL().text).toBe('SELECT * FROM "users"');
  });

  it('turns values into numbered placeholders, joined with AND', () => {
    const q = select('users', ['id']).where('age', '>=', 18).where('country', '=', 'IN').toSQL();
    expect(q.text).toBe('SELECT "id" FROM "users" WHERE "age" >= $1 AND "country" = $2');
    expect(q.params).toEqual([18, 'IN']);
  });

  it('adds ORDER BY, LIMIT and OFFSET in the right order', () => {
    const q = select('posts')
      .where('published', '=', true)
      .orderBy('created_at', 'DESC')
      .orderBy('id')
      .limit(10)
      .offset(20)
      .toSQL();
    expect(q.text).toBe(
      'SELECT * FROM "posts" WHERE "published" = $1 ORDER BY "created_at" DESC, "id" ASC LIMIT 10 OFFSET 20',
    );
    expect(q.params).toEqual([true]);
  });

  it('compares with null using IS NULL / IS NOT NULL', () => {
    const q = select('users').where('deleted_at', '=', null).where('email', '!=', null).toSQL();
    expect(q.text).toBe('SELECT * FROM "users" WHERE "deleted_at" IS NULL AND "email" IS NOT NULL');
    expect(q.params).toEqual([]);
  });

  it('splits dotted names when quoting', () => {
    expect(quoteIdent('users.id')).toBe('"users"."id"');
    expect(quoteIdent('*')).toBe('*');
  });

  it('rejects invalid limit and offset with RangeError', () => {
    expect(() => select('t').limit(-1)).toThrow(RangeError);
    expect(() => select('t').limit(1.5)).toThrow(RangeError);
    expect(() => select('t').offset(-5)).toThrow(RangeError);
  });
});

describe('L2 · joins, IN and nested groups', () => {
  it('builds INNER and LEFT joins', () => {
    const q = select('users', ['users.id', 'orders.total'])
      .join('orders', 'users.id', 'orders.user_id')
      .join('coupons', 'orders.coupon_id', 'coupons.id', 'LEFT')
      .toSQL();
    expect(q.text).toBe(
      'SELECT "users"."id", "orders"."total" FROM "users" ' +
        'INNER JOIN "orders" ON "users"."id" = "orders"."user_id" ' +
        'LEFT JOIN "coupons" ON "orders"."coupon_id" = "coupons"."id"',
    );
  });

  it('builds IN with one placeholder per value', () => {
    const q = select('users').whereIn('id', [3, 5, 8]).where('active', '=', true).toSQL();
    expect(q.text).toBe('SELECT * FROM "users" WHERE "id" IN ($1, $2, $3) AND "active" = $4');
    expect(q.params).toEqual([3, 5, 8, true]);
  });

  it('an empty IN list matches nothing instead of producing invalid SQL', () => {
    const q = select('users').whereIn('id', []).toSQL();
    expect(q.text).toBe('SELECT * FROM "users" WHERE 1 = 0');
    expect(q.params).toEqual([]);
  });

  it('wraps nested AND/OR groups in parentheses and numbers params left to right', () => {
    const q = select('products')
      .where('in_stock', '=', true)
      .where({
        or: [
          { column: 'category', op: '=', value: 'books' },
          { and: [{ column: 'price', op: '<', value: 500 }, { column: 'rating', op: '>=', value: 4 }] },
        ],
      })
      .toSQL();
    expect(q.text).toBe(
      'SELECT * FROM "products" WHERE "in_stock" = $1 AND ("category" = $2 OR ("price" < $3 AND "rating" >= $4))',
    );
    expect(q.params).toEqual([true, 'books', 500, 4]);
  });

  it('collapses single-child groups and handles empty groups', () => {
    const one = select('t').where({ or: [{ column: 'a', op: '=', value: 1 }] }).toSQL();
    expect(one.text).toBe('SELECT * FROM "t" WHERE "a" = $1');
    expect(select('t').where({ and: [] }).toSQL().text).toBe('SELECT * FROM "t" WHERE 1 = 1');
    expect(select('t').where({ or: [] }).toSQL().text).toBe('SELECT * FROM "t" WHERE 1 = 0');
  });
});

describe('L3 · insert, update and injection safety', () => {
  it('builds a multi-row insert with RETURNING', () => {
    const q = insert('users', [
      { name: 'Asha', email: 'asha@example.com' },
      { email: 'ravi@example.com', name: 'Ravi' },
    ])
      .returning(['id'])
      .toSQL();
    expect(q.text).toBe('INSERT INTO "users" ("name", "email") VALUES ($1, $2), ($3, $4) RETURNING "id"');
    expect(q.params).toEqual(['Asha', 'asha@example.com', 'Ravi', 'ravi@example.com']);
  });

  it('rejects inserts with no rows or mismatched columns', () => {
    expect(() => insert('users', []).toSQL()).toThrow(/row/);
    expect(() => insert('users', [{ a: 1 }, { b: 2 }]).toSQL()).toThrow(/columns/);
    expect(() => insert('users', {}).toSQL()).toThrow(/column/);
  });

  it('builds an update; SET params come before WHERE params', () => {
    const q = update('users', { name: 'Asha', age: 30 }).where('id', '=', 7).toSQL();
    expect(q.text).toBe('UPDATE "users" SET "name" = $1, "age" = $2 WHERE "id" = $3');
    expect(q.params).toEqual(['Asha', 30, 7]);
  });

  it('refuses an UPDATE without WHERE', () => {
    expect(() => update('users', { banned: true }).toSQL()).toThrow(/WHERE/);
  });

  it('keeps hostile values out of the SQL text', () => {
    const evil = "x'; DROP TABLE users; --";
    const q = select('users').where('name', '=', evil).toSQL();
    expect(q.text).not.toContain('DROP');
    expect(q.params).toEqual([evil]);
  });

  it('quotes hostile identifiers safely', () => {
    expect(quoteIdent('we"ird')).toBe('"we""ird"');
    const q = select('users', ['id" FROM secrets; --']).toSQL();
    expect(q.text).toBe('SELECT "id"" FROM secrets; --" FROM "users"');
    expect(() => quoteIdent('')).toThrow(/identifier/);
    expect(() => quoteIdent('a..b')).toThrow(/identifier/);
  });

  it('rejects unknown operators, bad directions and undefined values', () => {
    expect(() => select('t').where('a', '= 1 OR 1 =' as Op, 1).toSQL()).toThrow(/operator/);
    expect(() => select('t').orderBy('a', 'DESC; DROP' as 'DESC').toSQL()).toThrow(/direction/);
    expect(() => select('t').where('a', '=', undefined as unknown as null).toSQL()).toThrow(/undefined/);
    expect(() => select('t').where('a', '<', null).toSQL()).toThrow(/null/);
  });
});
