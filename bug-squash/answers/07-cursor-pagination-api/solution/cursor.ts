import type { SortKey } from './sort-key';

export class InvalidCursorError extends Error {
  constructor(message = 'invalid cursor') {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

/** Opaque cursor: base64url of the sort key of the last item on the page. */
export function encodeCursor(key: SortKey): string {
  const json = JSON.stringify({ t: key.createdAt, id: key.id });
  return Buffer.from(json, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): SortKey {
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError();
  }
  if (typeof data !== 'object' || data === null) throw new InvalidCursorError();
  const { t, id } = data as { t?: unknown; id?: unknown };
  if (typeof t !== 'number' || !Number.isFinite(t) || typeof id !== 'string') {
    throw new InvalidCursorError();
  }
  return { createdAt: t, id };
}
