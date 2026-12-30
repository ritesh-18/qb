export interface Table {
  headers: string[];
  rows: string[][];
}

export interface TableChunk {
  text: string;
  /** Index of the first row in this chunk (inclusive). */
  rowStart: number;
  /** Index after the last row in this chunk (exclusive). */
  rowEnd: number;
}

export interface ChunkOptions {
  maxTokens: number;
  countTokens: (text: string) => number;
}

// ---------- L1 ----------

/** Split one markdown table line into trimmed cells. `\|` is a literal pipe. */
export function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

const isSeparatorCell = (c: string) => /^:?-+:?$/.test(c);

function isSeparatorLine(line: string): boolean {
  return line.includes('-') && splitRow(line).every(isSeparatorCell);
}

export function parseMarkdownTable(md: string): Table {
  const lines = md
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');
  if (lines.length < 2 || !isSeparatorLine(lines[1]!)) throw new Error('missing separator row');
  const headers = splitRow(lines[0]!);
  if (splitRow(lines[1]!).length !== headers.length) throw new Error('separator row has the wrong number of cells');
  const rows = lines.slice(2).map((line, i) => {
    const cells = splitRow(line);
    if (cells.length > headers.length) throw new RangeError(`row ${i} has too many columns`);
    while (cells.length < headers.length) cells.push('');
    return cells;
  });
  return { headers, rows };
}

/** Find every table in a markdown document. Non-table text is ignored. */
export function extractTables(markdown: string): Table[] {
  const lines = markdown.split(/\r?\n/);
  const tables: Table[] = [];
  let i = 0;
  while (i < lines.length - 1) {
    if (lines[i]!.includes('|') && isSeparatorLine(lines[i + 1]!)) {
      let j = i + 2;
      while (j < lines.length && lines[j]!.includes('|') && lines[j]!.trim() !== '') j++;
      tables.push(parseMarkdownTable(lines.slice(i, j).join('\n')));
      i = j;
    } else {
      i++;
    }
  }
  return tables;
}

// ---------- L2 ----------

/** Empty headers become "Column N"; repeats become "Name (2)", "Name (3)". */
export function uniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((h, i) => {
    const base = h.trim() || `Column ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
}

export function serializeRows(table: Table, opts: { tableName?: string } = {}): string[] {
  const headers = uniqueHeaders(table.headers);
  const prefix = opts.tableName ? `${opts.tableName} | ` : '';
  const out: string[] = [];
  for (const row of table.rows) {
    const parts = headers.flatMap((h, i) => {
      const v = (row[i] ?? '').trim();
      return v ? [`${h}: ${v}`] : [];
    });
    if (parts.length > 0) out.push(prefix + parts.join('; '));
  }
  return out;
}

// ---------- L3 ----------

const escapeCell = (c: string) => c.replace(/\|/g, '\\|');

export function toMarkdown(headers: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map(escapeCell).join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

/** Greedy: fill each chunk with as many rows as fit, repeating the header in every chunk. */
export function chunkTable(table: Table, opts: ChunkOptions): TableChunk[] {
  const { maxTokens, countTokens } = opts;
  if (!Number.isInteger(maxTokens) || maxTokens < 1) throw new RangeError('maxTokens must be a positive integer');
  if (countTokens(toMarkdown(table.headers, [])) > maxTokens) throw new RangeError('header alone exceeds maxTokens');
  const chunks: TableChunk[] = [];
  let start = 0;
  while (start < table.rows.length) {
    if (countTokens(toMarkdown(table.headers, [table.rows[start]!])) > maxTokens) {
      throw new RangeError(`row ${start} is too large for maxTokens`);
    }
    let end = start + 1;
    while (end < table.rows.length && countTokens(toMarkdown(table.headers, table.rows.slice(start, end + 1))) <= maxTokens) {
      end++;
    }
    chunks.push({ text: toMarkdown(table.headers, table.rows.slice(start, end)), rowStart: start, rowEnd: end });
    start = end;
  }
  return chunks;
}
