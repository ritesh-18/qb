import { describe, it, expect, vi } from 'vitest';
import {
  splitRow,
  parseMarkdownTable,
  extractTables,
  uniqueHeaders,
  serializeRows,
  toMarkdown,
  chunkTable,
} from '../src/index';

const plans = `
| Plan | Price (INR) | Users |
|:-----|------:|:---:|
| Free | 0 | 1 |
| Pro  | 499 | 5 |
| Team | 1,999 |
`;

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('L1 · parse markdown tables', () => {
  it('splitRow handles optional outer pipes and escaped pipes', () => {
    expect(splitRow('| a | b |')).toEqual(['a', 'b']);
    expect(splitRow('a | b')).toEqual(['a', 'b']);
    expect(splitRow('| x \\| y | z |')).toEqual(['x | y', 'z']);
    expect(splitRow('| a |  |')).toEqual(['a', '']);
  });

  it('parses headers and rows, padding short rows', () => {
    expect(parseMarkdownTable(plans)).toEqual({
      headers: ['Plan', 'Price (INR)', 'Users'],
      rows: [
        ['Free', '0', '1'],
        ['Pro', '499', '5'],
        ['Team', '1,999', ''],
      ],
    });
  });

  it('a header with no rows is a valid, empty table', () => {
    expect(parseMarkdownTable('| a | b |\n|---|---|')).toEqual({ headers: ['a', 'b'], rows: [] });
  });

  it('requires a valid separator row and no extra columns', () => {
    expect(() => parseMarkdownTable('| a | b |\n| 1 | 2 |')).toThrow(/separator/);
    expect(() => parseMarkdownTable('| a | b |\n|---|')).toThrow(/separator/);
    expect(() => parseMarkdownTable('| a |\n|---|\n| 1 | 2 |')).toThrow(RangeError);
  });

  it('extractTables finds every table in a document', () => {
    const doc = `# Pricing\n\nSome text | with a pipe.\n${plans}\nMore text.\n\n| k | v |\n|---|---|\n| GST | 18% |\n`;
    const tables = extractTables(doc);
    expect(tables).toHaveLength(2);
    expect(tables[0]!.rows).toHaveLength(3);
    expect(tables[1]).toEqual({ headers: ['k', 'v'], rows: [['GST', '18%']] });
    expect(extractTables('no tables here')).toEqual([]);
  });
});

describe('L2 · row-wise serialization for embedding', () => {
  it('each row becomes "Header: value" pairs', () => {
    expect(serializeRows(parseMarkdownTable(plans))).toEqual([
      'Plan: Free; Price (INR): 0; Users: 1',
      'Plan: Pro; Price (INR): 499; Users: 5',
      'Plan: Team; Price (INR): 1,999',
    ]);
  });

  it('adds the table name as context', () => {
    const t = { headers: ['State', 'Capital'], rows: [['Karnataka', 'Bengaluru']] };
    expect(serializeRows(t, { tableName: 'Indian states' })).toEqual(['Indian states | State: Karnataka; Capital: Bengaluru']);
  });

  it('fixes empty and duplicate headers', () => {
    expect(uniqueHeaders(['Name', '', 'Name', 'Name', ' '])).toEqual(['Name', 'Column 2', 'Name (2)', 'Name (3)', 'Column 5']);
    const t = { headers: ['Q', 'Q'], rows: [['1', '2']] };
    expect(serializeRows(t)).toEqual(['Q: 1; Q (2): 2']);
  });

  it('skips rows where every cell is empty', () => {
    const t = { headers: ['a', 'b'], rows: [['', ' '], ['x', '']] };
    expect(serializeRows(t)).toEqual(['a: x']);
  });
});

describe('L3 · chunk large tables, keeping the header', () => {
  const big = {
    headers: ['id', 'city'],
    rows: Array.from({ length: 10 }, (_, i) => [String(i), `city${i}`]),
  };

  it('toMarkdown writes a header, a separator and escaped cells', () => {
    expect(toMarkdown(['a', 'b'], [['1', 'x|y']])).toBe('| a | b |\n| --- | --- |\n| 1 | x\\|y |');
    expect(parseMarkdownTable(toMarkdown(['a', 'b'], [['1', 'x|y']])).rows).toEqual([['1', 'x|y']]);
  });

  it('every chunk repeats the header and stays within maxTokens', () => {
    // header + separator = 10 words; each row = 5 words
    const chunks = chunkTable(big, { maxTokens: 22, countTokens: words });
    expect(chunks.map((c) => [c.rowStart, c.rowEnd])).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
      [8, 10],
    ]);
    for (const c of chunks) {
      expect(c.text.startsWith('| id | city |\n| --- | --- |')).toBe(true);
      expect(words(c.text)).toBeLessThanOrEqual(22);
    }
  });

  it('chunks cover every row exactly once, in order', () => {
    const chunks = chunkTable(big, { maxTokens: 37, countTokens: words });
    const rows = chunks.flatMap((c) => parseMarkdownTable(c.text).rows);
    expect(rows).toEqual(big.rows);
    expect(chunks[0]!.rowEnd - chunks[0]!.rowStart).toBe(5);
  });

  it('one chunk when everything fits; none for an empty table', () => {
    expect(chunkTable(big, { maxTokens: 1000, countTokens: words })).toHaveLength(1);
    expect(chunkTable({ headers: ['a'], rows: [] }, { maxTokens: 10, countTokens: words })).toEqual([]);
  });

  it('fails clearly when the header or a single row cannot fit', () => {
    expect(() => chunkTable(big, { maxTokens: 9, countTokens: words })).toThrow(/header/);
    const t = { headers: ['a'], rows: [['short'], ['a very long cell with many many words inside']] };
    expect(() => chunkTable(t, { maxTokens: 10, countTokens: words })).toThrow(/row 1/);
    expect(() => chunkTable(t, { maxTokens: 0, countTokens: words })).toThrow(RangeError);
  });

  it('uses the injected token counter', () => {
    const counter = vi.fn(words);
    chunkTable(big, { maxTokens: 22, countTokens: counter });
    expect(counter).toHaveBeenCalled();
  });
});
