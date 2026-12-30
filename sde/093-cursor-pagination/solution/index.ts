// ---------- L1: offset pagination ----------

export interface OffsetPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

export function paginateOffset<T>(items: readonly T[], page: number, pageSize: number): OffsetPage<T> {
  if (!Number.isInteger(page) || page < 1) throw new RangeError('page must be an integer >= 1');
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError('pageSize must be an integer >= 1');
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    hasNext: start + pageSize < total,
  };
}

// ---------- L2: opaque cursors ----------

export type SortValue = number | string;

export interface CursorData {
  v: SortValue;
  id: string;
}

export class InvalidCursorError extends Error {
  constructor(message = 'invalid cursor') {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

export function encodeCursor(data: CursorData): string {
  return Buffer.from(JSON.stringify({ v: data.v, id: data.id }), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): CursorData {
  if (!/^[A-Za-z0-9_-]+$/.test(cursor)) throw new InvalidCursorError();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError();
  }
  if (typeof parsed !== 'object' || parsed === null) throw new InvalidCursorError();
  const { v, id } = parsed as Record<string, unknown>;
  const vOk = typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
  if (!vOk || typeof id !== 'string') throw new InvalidCursorError();
  return { v: v as SortValue, id };
}

export interface CursorOptions<T> {
  sortBy: (row: T) => SortValue;
  limit: number;
  after?: string;
  before?: string; // L3
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
  prevCursor: string | null; // L3
  hasPrev: boolean; // L3
}

export const MAX_LIMIT = 100;

function compareKey(a: CursorData, b: CursorData): number {
  if (a.v < b.v) return -1;
  if (a.v > b.v) return 1;
  // The id breaks ties, so the order is total and every row has a unique position.
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Keyset pagination. The cursor stores the (sortValue, id) of a boundary row, so the
 * next page is "rows strictly after this key", whatever was inserted or deleted meanwhile.
 */
export function paginateCursor<T extends { id: string }>(rows: readonly T[], opts: CursorOptions<T>): CursorPage<T> {
  const { limit } = opts;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new RangeError(`limit must be an integer between 1 and ${MAX_LIMIT}`);
  }
  if (opts.after !== undefined && opts.before !== undefined) {
    throw new RangeError('after and before cannot be used together');
  }
  const after = opts.after !== undefined ? decodeCursor(opts.after) : undefined;
  const before = opts.before !== undefined ? decodeCursor(opts.before) : undefined;

  const keyed = rows
    .map((row) => ({ row, key: { v: opts.sortBy(row), id: row.id } }))
    .sort((a, b) => compareKey(a.key, b.key));

  // In a database this is `WHERE (v, id) > (:v, :id) ORDER BY v, id LIMIT :limit + 1`.
  let start: number;
  let end: number;
  if (before) {
    end = keyed.findIndex((k) => compareKey(k.key, before) >= 0);
    if (end === -1) end = keyed.length;
    start = Math.max(0, end - limit);
  } else {
    start = after ? keyed.findIndex((k) => compareKey(k.key, after) > 0) : 0;
    if (start === -1) start = keyed.length;
    end = Math.min(keyed.length, start + limit);
  }

  const page = keyed.slice(start, end);
  const first = page[0];
  const last = page[page.length - 1];
  const hasNext = last !== undefined && end < keyed.length;
  const hasPrev = first !== undefined && start > 0;
  return {
    items: page.map((k) => k.row),
    nextCursor: hasNext && last ? encodeCursor(last.key) : null,
    hasNext,
    prevCursor: hasPrev && first ? encodeCursor(first.key) : null,
    hasPrev,
  };
}
