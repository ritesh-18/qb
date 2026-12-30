// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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
  throw new Error('TODO');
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
  throw new Error('TODO');
}

export function decodeCursor(cursor: string): CursorData {
  throw new Error('TODO');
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

export function paginateCursor<T extends { id: string }>(rows: readonly T[], opts: CursorOptions<T>): CursorPage<T> {
  throw new Error('TODO');
}
