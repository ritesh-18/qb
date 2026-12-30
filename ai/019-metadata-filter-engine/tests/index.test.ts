import { describe, it, expect } from 'vitest';
import { evaluate, compile, toSql, FilterError, type Filter, type Schema } from '../src/index';

const doc = { lang: 'en', year: 2022, draft: false, source: 'wiki' };
const schema: Schema = { lang: 'string', year: 'number', draft: 'boolean', source: 'string' };
const bad = (f: unknown) => f as Filter; // for deliberately malformed filters

describe('L1 · parse and evaluate filter objects', () => {
  it('comparison operators on numbers and strings', () => {
    expect(evaluate({ eq: ['lang', 'en'] }, doc)).toBe(true);
    expect(evaluate({ ne: ['lang', 'en'] }, doc)).toBe(false);
    expect(evaluate({ gt: ['year', 2021] }, doc)).toBe(true);
    expect(evaluate({ gte: ['year', 2022] }, doc)).toBe(true);
    expect(evaluate({ lt: ['year', 2022] }, doc)).toBe(false);
    expect(evaluate({ lte: ['source', 'zzz'] }, doc)).toBe(true); // strings compare alphabetically
    expect(evaluate({ eq: ['draft', false] }, doc)).toBe(true);
  });

  it('in matches any of the listed values', () => {
    expect(evaluate({ in: ['lang', ['hi', 'en']] }, doc)).toBe(true);
    expect(evaluate({ in: ['lang', ['hi', 'fr']] }, doc)).toBe(false);
    expect(evaluate({ in: ['lang', []] }, doc)).toBe(false);
  });

  it('and, or, not, including the empty cases', () => {
    const f: Filter = { and: [{ eq: ['lang', 'en'] }, { or: [{ gt: ['year', 2030] }, { not: { eq: ['draft', true] } }] }] };
    expect(evaluate(f, doc)).toBe(true);
    expect(evaluate({ and: [] }, doc)).toBe(true);
    expect(evaluate({ or: [] }, doc)).toBe(false);
  });

  it('a missing field makes every comparison false, so not(...) of it is true', () => {
    expect(evaluate({ eq: ['author', 'x'] }, doc)).toBe(false);
    expect(evaluate({ ne: ['author', 'x'] }, doc)).toBe(false);
    expect(evaluate({ in: ['author', ['x']] }, doc)).toBe(false);
    expect(evaluate({ not: { eq: ['author', 'x'] } }, doc)).toBe(true);
    expect(evaluate({ eq: ['lang', 'en'] }, { lang: null })).toBe(false);
  });

  it('range comparisons between different types are false, not coerced', () => {
    expect(evaluate({ gt: ['year', 2020] }, { year: '2021' })).toBe(false);
    expect(evaluate({ eq: ['year', 2022] }, { year: '2022' })).toBe(false);
  });

  it('malformed filters throw FilterError', () => {
    expect(() => evaluate(bad({ like: ['lang', 'e%'] }), doc)).toThrow(/unknown operator/);
    expect(() => evaluate(bad({ eq: ['lang', 'en'], gt: ['year', 1] }), doc)).toThrow(/exactly one/);
    expect(() => evaluate(bad({ in: ['lang', 'en'] }), doc)).toThrow(FilterError);
    expect(() => evaluate(bad({ and: { eq: ['lang', 'en'] } }), doc)).toThrow(FilterError);
    expect(() => evaluate(bad({ eq: ['lang'] }), doc)).toThrow(FilterError);
  });
});

describe('L2 · compile once, validate fields and types', () => {
  it('compile returns a reusable predicate', () => {
    const p = compile({ and: [{ eq: ['lang', 'en'] }, { gte: ['year', 2020] }] }, schema);
    expect(p(doc)).toBe(true);
    expect(p({ ...doc, year: 2019 })).toBe(false);
    expect(p({ ...doc, lang: 'hi' })).toBe(false);
  });

  it('rejects unknown fields when a schema is given (works without a schema)', () => {
    expect(() => compile({ eq: ['author', 'x'] }, schema)).toThrow(/unknown field/);
    expect(compile({ eq: ['author', 'x'] })({ author: 'x' })).toBe(true);
  });

  it('rejects values of the wrong type, including inside in', () => {
    expect(() => compile({ eq: ['year', '2022'] }, schema)).toThrow(/type mismatch/);
    expect(() => compile({ in: ['lang', ['en', 3]] }, schema)).toThrow(/type mismatch/);
  });

  it('rejects range operators on booleans', () => {
    expect(() => compile({ gt: ['draft', 0] }, schema)).toThrow(/not supported/);
  });

  it('validates the whole tree at compile time, even branches that would never run', () => {
    const f: Filter = { or: [{ and: [] }, { not: { eq: ['nope', 1] } }] };
    expect(() => compile(f, schema)).toThrow(/unknown field/);
  });

  it('later changes to the filter object do not change a compiled predicate', () => {
    const f = { in: ['lang', ['en']] as ['lang', string[]] };
    const p = compile(f as Filter);
    f.in[1].push('hi');
    expect(p({ lang: 'hi' })).toBe(false);
  });

  it('is fast enough to run per document (100k evaluations)', () => {
    const p = compile({ and: [{ in: ['lang', ['en', 'hi']] }, { gt: ['year', 2000] }, { not: { eq: ['draft', true] } }] }, schema);
    const start = performance.now();
    let hits = 0;
    for (let i = 0; i < 100_000; i++) if (p({ lang: i % 2 ? 'en' : 'fr', year: 2000 + (i % 25), draft: false })) hits++;
    expect(hits).toBe(48_000); // odd i, minus the 2,000 where year is exactly 2000
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · translate to a parameterised SQL WHERE clause (pgvector-style JSONB metadata)', () => {
  it('a single comparison', () => {
    expect(toSql({ eq: ['lang', 'en'] }, schema)).toEqual({
      sql: "COALESCE(metadata->>'lang' = $1, FALSE)",
      params: ['en'],
    });
  });

  it('casts by schema type and numbers params in order', () => {
    expect(toSql({ and: [{ gte: ['year', 2020] }, { eq: ['draft', false] }, { ne: ['source', 'web'] }] }, schema)).toEqual({
      sql:
        "(COALESCE((metadata->>'year')::numeric >= $1, FALSE) AND COALESCE((metadata->>'draft')::boolean = $2, FALSE)" +
        " AND COALESCE(metadata->>'source' <> $3, FALSE))",
      params: [2020, false, 'web'],
    });
  });

  it('in, or, not, and the empty groups', () => {
    expect(toSql({ or: [{ in: ['lang', ['en', 'hi']] }, { not: { and: [] } }, { or: [] }] }, schema)).toEqual({
      sql: "(COALESCE(metadata->>'lang' = ANY($1), FALSE) OR (NOT TRUE) OR FALSE)",
      params: [['en', 'hi']],
    });
  });

  it('supports a custom column and starting parameter index', () => {
    const out = toSql({ eq: ['lang', 'en'] }, schema, { column: 'meta', startIndex: 3 });
    expect(out).toEqual({ sql: "COALESCE(meta->>'lang' = $3, FALSE)", params: ['en'] });
  });

  it('never puts values in the SQL text and refuses unsafe identifiers', () => {
    const out = toSql({ eq: ['lang', "en'; DROP TABLE docs; --"] }, schema);
    expect(out.sql).not.toContain('DROP');
    expect(out.params).toEqual(["en'; DROP TABLE docs; --"]);
    expect(() => toSql({ eq: ["x'--", 1] }, { "x'--": 'number' })).toThrow(/invalid field/);
    expect(() => toSql({ eq: ['lang', 'en'] }, schema, { column: 'm; drop' })).toThrow(/invalid column/);
  });

  it('validates with the schema like compile does', () => {
    expect(() => toSql({ eq: ['author', 'x'] }, schema)).toThrow(/unknown field/);
    expect(() => toSql({ gt: ['year', 'abc'] }, schema)).toThrow(/type mismatch/);
  });
});
