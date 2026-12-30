import { describe, it, expect } from 'vitest';
import { parse, parseWithHeaders, CsvStreamParser, CsvError } from '../src/index';

function caught(fn: () => unknown): CsvError {
  try {
    fn();
  } catch (e) {
    if (e instanceof CsvError) return e;
    throw e;
  }
  throw new Error('expected a CsvError');
}

function streamRows(chunks: string[], delimiter?: string) {
  const rows: { row: string[]; line: number }[] = [];
  const p = new CsvStreamParser({ delimiter, onRow: (row, line) => rows.push({ row, line }) });
  for (const c of chunks) p.write(c);
  p.end();
  return rows;
}

describe('L1 · simple rows and headers', () => {
  it('splits rows on newlines and fields on commas', () => {
    expect(parse('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });

  it('handles \\r\\n, a trailing newline, empty fields and blank lines', () => {
    expect(parse('a,b\r\n1,\r\n')).toEqual([['a', 'b'], ['1', '']]);
    expect(parse('x\n\n\ny\n')).toEqual([['x'], ['y']]);
    expect(parse(',,')).toEqual([['', '', '']]);
    expect(parse('')).toEqual([]);
  });

  it('keeps spaces inside fields', () => {
    expect(parse(' a , b ')).toEqual([[' a ', ' b ']]);
  });

  it('parseWithHeaders maps each row to an object', () => {
    expect(parseWithHeaders('name,city\nAsha,Pune\nRavi,Delhi\n')).toEqual([
      { name: 'Asha', city: 'Pune' },
      { name: 'Ravi', city: 'Delhi' },
    ]);
    expect(parseWithHeaders('name,city\n')).toEqual([]);
  });

  it('parseWithHeaders rejects rows with the wrong number of fields, and duplicate headers', () => {
    const err = caught(() => parseWithHeaders('a,b\n1,2\n3\n'));
    expect(err.message).toMatch(/expected 2 fields but found 1/);
    expect(err.line).toBe(3);
    expect(() => parseWithHeaders('id,id\n1,2')).toThrow(/duplicate header/);
  });
});

describe('L2 · quotes, escapes, newlines in fields, delimiters', () => {
  it('quoted fields can contain the delimiter', () => {
    expect(parse('"Pune, MH",411001')).toEqual([['Pune, MH', '411001']]);
  });

  it('two quotes inside a quoted field mean one quote', () => {
    expect(parse('"He said ""hi""",x')).toEqual([['He said "hi"', 'x']]);
    expect(parse('""')).toEqual([['']]);
  });

  it('quoted fields can contain newlines, including \\r\\n', () => {
    expect(parse('id,note\n1,"line one\nline two"\n2,"a\r\nb"')).toEqual([
      ['id', 'note'],
      ['1', 'line one\nline two'],
      ['2', 'a\r\nb'],
    ]);
  });

  it('supports a custom delimiter and rejects bad ones', () => {
    expect(parse('a;b\n"x;y";z', { delimiter: ';' })).toEqual([['a', 'b'], ['x;y', 'z']]);
    expect(parse('a\tb', { delimiter: '\t' })).toEqual([['a', 'b']]);
    expect(() => parse('a', { delimiter: ';;' })).toThrow(RangeError);
    expect(() => parse('a', { delimiter: '"' })).toThrow(RangeError);
  });

  it('rejects malformed quoting with CsvError', () => {
    expect(caught(() => parse('"abc"def,1')).message).toMatch(/after closing quote/);
    expect(caught(() => parse('ab"c,1')).message).toMatch(/quote inside an unquoted field/);
    expect(caught(() => parse('a,"never closed\n1,2')).message).toMatch(/unterminated/);
  });

  it('a row with a single quoted empty field is not treated as a blank line', () => {
    expect(parse('a\n""\nb')).toEqual([['a'], [''], ['b']]);
  });
});

describe('L3 · streaming with chunks, row callback, line numbers', () => {
  it('gives the same rows no matter where the chunks are split', () => {
    const text = 'id,note\r\n1,"a ""quoted"", multi\r\nline"\r\n2,plain\r\n';
    const whole = parse(text);
    for (let size = 1; size <= 7; size++) {
      const chunks: string[] = [];
      for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
      expect(streamRows(chunks).map((r) => r.row)).toEqual(whole);
    }
  });

  it('emits rows as soon as they are complete', () => {
    const rows: string[][] = [];
    const p = new CsvStreamParser({ onRow: (row) => rows.push(row) });
    p.write('a,b\n1,');
    expect(rows).toEqual([['a', 'b']]);
    p.write('2\n3');
    expect(rows).toEqual([['a', 'b'], ['1', '2']]);
    p.end();
    expect(rows).toEqual([['a', 'b'], ['1', '2'], ['3']]);
  });

  it('reports the line each row starts on, counting newlines inside quotes and blank lines', () => {
    const rows = streamRows(['h1,h2\n', '"multi\nline",x\n\n', 'last,row']);
    expect(rows.map((r) => r.line)).toEqual([1, 2, 5]);
  });

  it('a \\r\\n split across chunks counts as one line break', () => {
    const rows = streamRows(['a\r', '\nb\r', '\nc']);
    expect(rows).toEqual([
      { row: ['a'], line: 1 },
      { row: ['b'], line: 2 },
      { row: ['c'], line: 3 },
    ]);
  });

  it('errors carry the line number', () => {
    const err1 = caught(() => streamRows(['a,b\n', 'c,"d"x\n']));
    expect(err1.line).toBe(2);
    expect(err1.message).toMatch(/^line 2: /);
    const err2 = caught(() => streamRows(['a\nb\n"open', ' quote\nmore']));
    expect(err2.line).toBe(3); // where the quote was opened
    expect(err2.message).toMatch(/unterminated/);
  });

  it('end() is safe to call twice and write after end throws', () => {
    const p = new CsvStreamParser({ onRow: () => {} });
    p.write('a');
    p.end();
    p.end();
    expect(() => p.write('b')).toThrow(/after end/);
  });
});
