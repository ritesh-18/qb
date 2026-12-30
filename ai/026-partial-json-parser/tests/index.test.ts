import { describe, it, expect } from 'vitest';
import { JsonStreamSplitter, parsePartialJson, PartialJsonStream, type FieldUpdate } from '../src/index';

/** Feed text one character at a time. */
const byChar = (s: string) => s.split('');

describe('L1 · complete values from a stream of chunks', () => {
  it('returns a value once it is complete', () => {
    const s = new JsonStreamSplitter();
    expect(s.push('{"a":')).toEqual([]);
    expect(s.pending).toBe(true);
    expect(s.push('1}')).toEqual([{ a: 1 }]);
    expect(s.pending).toBe(false);
  });

  it('splits back-to-back values and newline-delimited JSON', () => {
    const s = new JsonStreamSplitter();
    expect(s.push('{"a":1}{"b":2}\n[3,4]\n{"c"')).toEqual([{ a: 1 }, { b: 2 }, [3, 4]]);
    expect(s.push(':5}')).toEqual([{ c: 5 }]);
  });

  it('is not fooled by braces and quotes inside strings', () => {
    const s = new JsonStreamSplitter();
    const out: unknown[] = [];
    for (const c of byChar('{"t":"} ] \\" {"}{"u":"\\\\"}')) out.push(...s.push(c));
    expect(out).toEqual([{ t: '} ] " {' }, { u: '\\' }]);
  });

  it('rejects junk between values with a SyntaxError', () => {
    const s = new JsonStreamSplitter();
    expect(() => s.push('{"a":1} x')).toThrow(SyntaxError);
  });

  it('end() throws if a value is unfinished, and is fine otherwise', () => {
    const a = new JsonStreamSplitter();
    a.push('{"a":1}  \n');
    expect(() => a.end()).not.toThrow();
    expect(a.pending).toBe(false);
    const b = new JsonStreamSplitter();
    b.push('[1,2');
    expect(() => b.end()).toThrow(SyntaxError);
  });
});

describe('L2 · best-effort parse of incomplete JSON', () => {
  it('complete JSON parses exactly like JSON.parse', () => {
    const text = '{"a":[1,2.5,-3e2,true,false,null],"b":{"c":"x\\ny \\u00e9"}}';
    expect(parsePartialJson(text)).toEqual(JSON.parse(text));
  });

  it('closes open strings, arrays and objects', () => {
    expect(parsePartialJson('{"name":"Asha Ver')).toEqual({ name: 'Asha Ver' });
    expect(parsePartialJson('{"tags":["a","b')).toEqual({ tags: ['a', 'b'] });
    expect(parsePartialJson('[[1,[2')).toEqual([[1, [2]]]);
  });

  it('drops keys that have no value yet, and half-written keys', () => {
    expect(parsePartialJson('{"a":1,"b":')).toEqual({ a: 1 });
    expect(parsePartialJson('{"a":1,"b"')).toEqual({ a: 1 });
    expect(parsePartialJson('{"a":1,"bo')).toEqual({ a: 1 });
    expect(parsePartialJson('{"a":1,')).toEqual({ a: 1 });
  });

  it('keeps the usable part of numbers and drops partial literals and escapes', () => {
    expect(parsePartialJson('[12')).toEqual([12]);
    expect(parsePartialJson('[1.')).toEqual([1]);
    expect(parsePartialJson('[1e')).toEqual([1]);
    expect(parsePartialJson('[-')).toEqual([]);
    expect(parsePartialJson('{"ok":tr')).toEqual({});
    expect(parsePartialJson('["ab\\')).toEqual(['ab']);
    expect(parsePartialJson('["ab\\u00')).toEqual(['ab']);
  });

  it('empty input gives undefined; every prefix of valid JSON parses without throwing', () => {
    expect(parsePartialJson('')).toBeUndefined();
    expect(parsePartialJson('  ')).toBeUndefined();
    const full = '{"steps":[{"id":1,"done":false,"note":"a \\"quote\\""},{"id":22}],"n":null}';
    for (let i = 0; i <= full.length; i++) expect(() => parsePartialJson(full.slice(0, i))).not.toThrow();
    expect(parsePartialJson(full)).toEqual(JSON.parse(full));
  });

  it('still rejects input that can never become valid JSON', () => {
    expect(() => parsePartialJson('{"a": x')).toThrow(SyntaxError);
    expect(() => parsePartialJson('[1, 2]]')).toThrow(SyntaxError);
    expect(() => parsePartialJson('{"a":1 : 2}')).toThrow(SyntaxError);
  });
});

describe('L3 · field-level updates', () => {
  function run(chunks: string[]) {
    const updates: FieldUpdate[] = [];
    const s = new PartialJsonStream((u) => updates.push(u));
    for (const c of chunks) s.push(c);
    return { updates, s };
  }

  it('emits each value once, with its path, as soon as it is complete', () => {
    const { updates } = run(byChar('{"title":"Hi","tags":["x","y"],"n":3}'));
    expect(updates).toEqual([
      { path: ['title'], value: 'Hi' },
      { path: ['tags', 0], value: 'x' },
      { path: ['tags', 1], value: 'y' },
      { path: ['tags'], value: ['x', 'y'] },
      { path: ['n'], value: 3 },
      { path: [], value: { title: 'Hi', tags: ['x', 'y'], n: 3 } },
    ]);
  });

  it('does not emit a number until something follows it', () => {
    const { updates, s } = run(['{"n":12']);
    expect(updates).toEqual([]);
    expect(s.snapshot()).toEqual({ n: 12 });
    s.push('3,');
    expect(updates).toEqual([{ path: ['n'], value: 123 }]);
  });

  it('does not emit a string until its closing quote arrives', () => {
    const { updates, s } = run(['{"answer":"The capital is']);
    expect(updates).toEqual([]);
    expect(s.snapshot()).toEqual({ answer: 'The capital is' });
    s.push(' Delhi"');
    expect(updates).toEqual([{ path: ['answer'], value: 'The capital is Delhi' }]);
  });

  it('gives the same updates however the text is chunked', () => {
    const text = '{"a":{"b":[true,null]},"c":"d"}';
    const whole = run([text]).updates;
    const chars = run(byChar(text)).updates;
    const halves = run([text.slice(0, 13), text.slice(13)]).updates;
    expect(chars).toEqual(whole);
    expect(halves).toEqual(whole);
    expect(whole.map((u) => u.path)).toEqual([['a', 'b', 0], ['a', 'b', 1], ['a', 'b'], ['a'], ['c'], []]);
  });
});
