export interface CsvOptions {
  delimiter?: string;
}

export class CsvError extends Error {
  constructor(message: string, readonly line: number) {
    super(`line ${line}: ${message}`);
    this.name = 'CsvError';
  }
}

export type RowHandler = (row: string[], line: number) => void;

const enum State {
  FieldStart, // at the start of a field
  Unquoted, // inside a field without quotes
  Quoted, // inside "..."
  QuoteInQuoted, // just saw a quote inside a quoted field: escape ("") or end of field
}

function checkDelimiter(d: string): void {
  if (d.length !== 1 || d === '"' || d === '\n' || d === '\r') {
    throw new RangeError('delimiter must be one character, not a quote or newline');
  }
}

/**
 * Character-by-character state machine. It keeps all its state between write() calls,
 * so a chunk can end anywhere: mid-field, mid-quote, or between \r and \n.
 */
export class CsvStreamParser {
  private readonly delimiter: string;
  private readonly onRow: RowHandler;
  private state = State.FieldStart;
  private field = '';
  private row: string[] = [];
  private rowHasQuotedField = false;
  private line = 1; // current line
  private rowLine = 1; // line where the current row started
  private quoteLine = 1; // line where the open quote started
  private skipLF = false; // last char was \r, so a following \n is part of the same line break
  private ended = false;

  constructor(opts: CsvOptions & { onRow: RowHandler }) {
    this.delimiter = opts.delimiter ?? ',';
    checkDelimiter(this.delimiter);
    this.onRow = opts.onRow;
  }

  write(chunk: string): void {
    if (this.ended) throw new Error('write after end');
    for (const c of chunk) this.consume(c);
  }

  end(): void {
    if (this.ended) return;
    this.ended = true;
    if (this.state === State.Quoted) throw new CsvError('unterminated quoted field', this.quoteLine);
    if (this.state !== State.FieldStart || this.row.length > 0) this.endRow();
  }

  private consume(c: string): void {
    if (this.skipLF) {
      this.skipLF = false;
      if (c === '\n') {
        // \r\n is one line break, already counted. Inside quotes the \n is still part of the value.
        if (this.state === State.Quoted) this.field += c;
        return;
      }
    }
    const newline = c === '\n' || c === '\r';

    switch (this.state) {
      case State.Quoted:
        if (c === '"') this.state = State.QuoteInQuoted;
        else {
          this.field += c;
          if (newline) this.newLine(c);
        }
        return;

      case State.QuoteInQuoted:
        if (c === '"') {
          this.field += '"';
          this.state = State.Quoted;
          return;
        }
        if (c === this.delimiter) return this.endField();
        if (newline) return this.lineBreak(c);
        throw new CsvError(`unexpected character ${JSON.stringify(c)} after closing quote`, this.line);

      case State.FieldStart:
        if (c === '"') {
          this.state = State.Quoted;
          this.rowHasQuotedField = true;
          this.quoteLine = this.line;
          return;
        }
      // falls through: anything else starts an unquoted field
      case State.Unquoted:
        if (c === this.delimiter) return this.endField();
        if (newline) return this.lineBreak(c);
        if (c === '"') throw new CsvError('quote inside an unquoted field', this.line);
        this.field += c;
        this.state = State.Unquoted;
        return;
    }
  }

  private newLine(c: string): void {
    this.line++;
    if (c === '\r') this.skipLF = true;
  }

  private endField(): void {
    this.row.push(this.field);
    this.field = '';
    this.state = State.FieldStart;
  }

  private lineBreak(c: string): void {
    this.endRow();
    this.newLine(c);
    this.rowLine = this.line;
  }

  private endRow(): void {
    this.row.push(this.field);
    const row = this.row;
    const blank = row.length === 1 && row[0] === '' && !this.rowHasQuotedField;
    this.row = [];
    this.field = '';
    this.state = State.FieldStart;
    this.rowHasQuotedField = false;
    if (!blank) this.onRow(row, this.rowLine);
  }
}

export function parse(text: string, opts: CsvOptions = {}): string[][] {
  const rows: string[][] = [];
  const p = new CsvStreamParser({ ...opts, onRow: (row) => rows.push(row) });
  p.write(text);
  p.end();
  return rows;
}

export function parseWithHeaders(text: string, opts: CsvOptions = {}): Record<string, string>[] {
  let headers: string[] | undefined;
  const out: Record<string, string>[] = [];
  const p = new CsvStreamParser({
    ...opts,
    onRow: (row, line) => {
      if (!headers) {
        if (new Set(row).size !== row.length) throw new CsvError('duplicate header', line);
        headers = row;
        return;
      }
      if (row.length !== headers.length) {
        throw new CsvError(`expected ${headers.length} fields but found ${row.length}`, line);
      }
      const rec: Record<string, string> = {};
      headers.forEach((h, i) => (rec[h] = row[i]!));
      out.push(rec);
    },
  });
  p.write(text);
  p.end();
  return out;
}
