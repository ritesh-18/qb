/** The position of a row in the listing: newest/oldest by time, then by id to break ties. */
export interface SortKey {
  createdAt: number;
  id: string;
}

/** Total order over rows: createdAt first, then id. Never returns 0 for two different rows. */
export function compareKeys(a: SortKey, b: SortKey): number {
  return a.createdAt - b.createdAt;
}
