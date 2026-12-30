/** The position of a row in the listing: newest/oldest by time, then by id to break ties. */
export interface SortKey {
  createdAt: number;
  id: string;
}

/** Total order over rows: createdAt first, then id. Never returns 0 for two different rows. */
export function compareKeys(a: SortKey, b: SortKey): number {
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
