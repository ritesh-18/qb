// Write your solution here. Keep exported names and signatures.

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

export function splitRow(line: string): string[] {
  throw new Error('TODO');
}

export function parseMarkdownTable(md: string): Table {
  throw new Error('TODO');
}

export function extractTables(markdown: string): Table[] {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function uniqueHeaders(headers: string[]): string[] {
  throw new Error('TODO');
}

export function serializeRows(table: Table, opts: { tableName?: string } = {}): string[] {
  throw new Error('TODO');
}

// ---------- L3 ----------

export function toMarkdown(headers: string[], rows: string[][]): string {
  throw new Error('TODO');
}

export function chunkTable(table: Table, opts: ChunkOptions): TableChunk[] {
  throw new Error('TODO');
}
