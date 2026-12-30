import { parseCsv, toRecord } from './csv';
import type { InMemoryProductDb } from './db';
import { REQUIRED_COLUMNS, validateProduct, type Product } from './validate';

export interface RowError {
  /** Line number in the uploaded file (the header is line 1). */
  row: number;
  message: string;
}

export interface ImportReport {
  totalRows: number;
  inserted: number;
  errors: RowError[];
}

export interface ImportOptions {
  batchSize?: number;
}

export class MissingColumnsError extends Error {
  constructor(readonly missing: string[]) {
    super(`missing required columns: ${missing.join(', ')}`);
    this.name = 'MissingColumnsError';
  }
}

export async function importProducts(
  text: string,
  db: InMemoryProductDb,
  options: ImportOptions = {},
): Promise<ImportReport> {
  const batchSize = options.batchSize ?? 500;
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError('batchSize must be a positive integer');
  }

  const { header, rows } = parseCsv(text);
  const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) throw new MissingColumnsError(missing);

  const errors: RowError[] = [];
  let batch: Product[] = [];
  let inserted = 0;

  for (const row of rows) {
    if (row.fields.length !== header.length) {
      errors.push({ row: row.line, message: `expected ${header.length} columns, got ${row.fields.length}` });
      continue;
    }
    const result = validateProduct(toRecord(header, row.fields));
    if (!result.ok) {
      errors.push({ row: row.line, message: result.errors.join('; ') });
      continue;
    }
    batch.push(result.value);
    if (batch.length === batchSize) {
      inserted += await db.insertMany(batch);
      batch = [];
    }
  }

  if (batch.length > 0) {
    inserted += await db.insertMany(batch);
  }

  return { totalRows: rows.length, inserted, errors };
}
