export interface CsvRow {
  /** 1-based line number in the original file, so errors can point at it. */
  line: number;
  fields: string[];
}

export interface ParsedCsv {
  header: string[];
  rows: CsvRow[];
}

export class CsvFormatError extends Error {
  constructor(message: string, readonly line: number) {
    super(`line ${line}: ${message}`);
    this.name = 'CsvFormatError';
  }
}

const BOM = '\uFEFF';

/**
 * Parses one CSV line. Supports quoted fields, commas inside quotes
 * and escaped quotes ("" inside a quoted field). Multi-line fields are
 * not supported: the exporters we accept never produce them.
 */
export function parseLine(line: string, lineNumber: number): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else {
      current += ch;
    }
  }

  if (inQuotes) throw new CsvFormatError('unterminated quoted field', lineNumber);
  fields.push(current);
  return fields;
}

export function parseCsv(text: string): ParsedCsv {
  const content = text.startsWith(BOM) ? text.slice(1) : text;
  const lines = content.split(/\r?\n/);

  let header: string[] | undefined;
  const rows: CsvRow[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? '';
    if (raw.trim() === '') continue;
    const lineNumber = i + 1;
    const fields = parseLine(raw, lineNumber);
    if (!header) {
      header = fields.map((h) => h.toLowerCase());
    } else {
      rows.push({ line: lineNumber, fields });
    }
  }

  if (!header) throw new CsvFormatError('file has no header row', 1);
  return { header, rows };
}

/** Turns a row into a column-name -> value record using the header. */
export function toRecord(header: string[], fields: string[]): Record<string, string> {
  const record: Record<string, string> = {};
  header.forEach((name, index) => {
    record[name] = fields[index] ?? '';
  });
  return record;
}
