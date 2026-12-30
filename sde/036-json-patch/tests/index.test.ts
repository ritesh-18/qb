import { describe, it, expect } from 'vitest';
import { deepEqual, diff, apply, invert, merge3, PatchError, type JsonValue, type Operation } from '../src/index';

describe('L1 · diff', () => {
  it('deepEqual compares structure, not identity', () => {
    expect(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 1, b: undefined as unknown as JsonValue })).toBe(false);
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
    expect(deepEqual(null, {})).toBe(false);
  });

  it('produces remove, add and replace ops for object keys', () => {
    const a = { name: 'Asha', age: 30, city: 'Pune' };
    const b = { name: 'Asha', age: 31, team: 'core' };
    expect(diff(a, b)).toEqual([
      { op: 'remove', path: '/city' },
      { op: 'replace', path: '/age', value: 31 },
      { op: 'add', path: '/team', value: 'core' },
    ]);
  });

  it('recurses into nested objects and treats arrays as whole values', () => {
    const a = { user: { profile: { theme: 'dark' } }, tags: [1, 2] };
    const b = { user: { profile: { theme: 'light' } }, tags: [1, 2, 3] };
    expect(diff(a, b)).toEqual([
      { op: 'replace', path: '/user/profile/theme', value: 'light' },
      { op: 'replace', path: '/tags', value: [1, 2, 3] },
    ]);
  });

  it('returns [] for equal docs and replaces the root when types differ', () => {
    expect(diff({ a: [1] }, { a: [1] })).toEqual([]);
    expect(diff({ a: 1 }, [1])).toEqual([{ op: 'replace', path: '', value: [1] }]);
    expect(diff({ a: null }, { a: {} })).toEqual([{ op: 'replace', path: '/a', value: {} }]);
  });

  it('escapes "/" and "~" in keys as JSON Pointer does', () => {
    expect(diff({}, { 'a/b': 1, 'm~n': 2 })).toEqual([
      { op: 'add', path: '/a~1b', value: 1 },
      { op: 'add', path: '/m~0n', value: 2 },
    ]);
    // keys that exist on Object.prototype are still normal keys
    expect(diff({}, { constructor: 1 })).toEqual([{ op: 'add', path: '/constructor', value: 1 }]);
  });
});

describe('L2 · apply', () => {
  it('apply(a, diff(a, b)) gives b, without changing a', () => {
    const a: JsonValue = { x: 1, nested: { y: [1, 2], z: 'keep' }, gone: true };
    const b: JsonValue = { x: 2, nested: { y: [3], z: 'keep', w: null } };
    const before = structuredClone(a);
    expect(apply(a, diff(a, b))).toEqual(b);
    expect(a).toEqual(before);
  });

  it('handles array add (insert and "-" append), remove and replace', () => {
    const doc = { list: ['a', 'b', 'c'] };
    expect(apply(doc, [{ op: 'add', path: '/list/1', value: 'X' }])).toEqual({ list: ['a', 'X', 'b', 'c'] });
    expect(apply(doc, [{ op: 'add', path: '/list/-', value: 'Z' }])).toEqual({ list: ['a', 'b', 'c', 'Z'] });
    expect(apply(doc, [{ op: 'add', path: '/list/3', value: 'end' }])).toEqual({ list: ['a', 'b', 'c', 'end'] });
    expect(apply(doc, [{ op: 'remove', path: '/list/0' }])).toEqual({ list: ['b', 'c'] });
    expect(apply(doc, [{ op: 'replace', path: '/list/2', value: 'C' }])).toEqual({ list: ['a', 'b', 'C'] });
  });

  it('test op passes on deep-equal values and fails the whole patch otherwise', () => {
    const doc = { version: 3, data: { a: [1] } };
    const ok: Operation[] = [
      { op: 'test', path: '/version', value: 3 },
      { op: 'replace', path: '/version', value: 4 },
    ];
    expect(apply(doc, ok)).toEqual({ version: 4, data: { a: [1] } });
    expect(apply(doc, [{ op: 'test', path: '/data', value: { a: [1] } }])).toEqual(doc);
    expect(() => apply(doc, [{ op: 'test', path: '/version', value: 2 }])).toThrow(/test failed/);
  });

  it('reports errors as PatchError with the index of the failing op', () => {
    const doc = { a: { b: 1 }, list: [1] };
    const cases: [Operation[], number][] = [
      [[{ op: 'remove', path: '/missing' }], 0],
      [[{ op: 'replace', path: '/a/b', value: 2 }, { op: 'add', path: '/nope/x', value: 1 }], 1],
      [[{ op: 'add', path: '/list/5', value: 1 }], 0],
      [[{ op: 'remove', path: '/list/1' }], 0],
      [[{ op: 'replace', path: '/list/01', value: 1 }], 0],
      [[{ op: 'add', path: 'no-slash', value: 1 }], 0],
    ];
    for (const [patch, index] of cases) {
      let caught: unknown;
      try {
        apply(doc, patch);
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(PatchError);
      expect((caught as PatchError).index).toBe(index);
    }
  });

  it('add on an existing object key replaces it; empty path replaces the root', () => {
    expect(apply({ a: 1 }, [{ op: 'add', path: '/a', value: 2 }])).toEqual({ a: 2 });
    expect(apply({ a: 1 }, [{ op: 'replace', path: '', value: [1, 2] }])).toEqual([1, 2]);
    expect(apply({ 'a/b': 1 }, [{ op: 'remove', path: '/a~1b' }])).toEqual({});
  });

  it('does not share references between the patch value and the result', () => {
    const value = { deep: [1] };
    const out = apply({}, [{ op: 'add', path: '/v', value }]) as { v: { deep: number[] } };
    out.v.deep.push(2);
    expect(value.deep).toEqual([1]);
  });
});

describe('L3 · invert and three-way merge', () => {
  it('invert undoes a patch', () => {
    const doc: JsonValue = { a: 1, b: { c: [1, 2, 3] }, d: 'x' };
    const patch: Operation[] = [
      { op: 'replace', path: '/a', value: 2 },
      { op: 'remove', path: '/d' },
      { op: 'add', path: '/b/c/1', value: 99 },
      { op: 'add', path: '/b/c/-', value: 100 },
      { op: 'add', path: '/b/new', value: true },
      { op: 'add', path: '/a', value: 3 },
      { op: 'test', path: '/a', value: 3 },
      { op: 'remove', path: '/b/c/0' },
    ];
    const after = apply(doc, patch);
    expect(apply(after, invert(doc, patch))).toEqual(doc);
  });

  it('invert produces the expected ops in reverse order', () => {
    const doc = { a: 1, list: ['x'] };
    expect(
      invert(doc, [
        { op: 'replace', path: '/a', value: 5 },
        { op: 'add', path: '/list/-', value: 'y' },
      ]),
    ).toEqual([
      { op: 'remove', path: '/list/1' },
      { op: 'replace', path: '/a', value: 1 },
    ]);
  });

  it('merge3 combines changes to different keys', () => {
    const base = { title: 'Doc', body: 'v1', meta: { tags: ['a'], owner: 'asha' } };
    const ours = { title: 'Doc 2', body: 'v1', meta: { tags: ['a'], owner: 'asha' } };
    const theirs = { title: 'Doc', body: 'v2', meta: { tags: ['a', 'b'], owner: 'asha' }, extra: 1 };
    expect(merge3(base, ours, theirs)).toEqual({
      merged: { title: 'Doc 2', body: 'v2', meta: { tags: ['a', 'b'], owner: 'asha' }, extra: 1 },
      conflicts: [],
    });
  });

  it('merge3 reports conflicts, keeps "ours", and handles deletions', () => {
    const base = { price: 100, stock: 5, note: 'old', sku: 'X' };
    const ours = { price: 120, stock: 5, sku: 'X' }; // deleted note
    const theirs = { price: 110, stock: 4, note: 'old' }; // deleted sku
    const { merged, conflicts } = merge3(base, ours, theirs);
    expect(merged).toEqual({ price: 120, stock: 4 });
    expect(conflicts).toEqual([{ path: '/price', base: 100, ours: 120, theirs: 110 }]);
  });

  it('merge3 flags delete-vs-edit and identical edits are not conflicts', () => {
    const base = { a: 1, b: 1 };
    const ours = { b: 2 }; // deleted a
    const theirs = { a: 5, b: 2 }; // edited a; both set b to 2
    const { merged, conflicts } = merge3(base, ours, theirs);
    expect(merged).toEqual({ b: 2 });
    expect(conflicts).toEqual([{ path: '/a', base: 1, ours: undefined, theirs: 5 }]);
  });
});
