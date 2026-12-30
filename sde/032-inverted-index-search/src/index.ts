// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface RankedHit {
  id: string;
  score: number;
}

export interface SearchPage {
  results: RankedHit[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Lowercase, then keep runs of letters and digits. */
export function tokenize(text: string): string[] {
  throw new Error('TODO');
}

export class SearchIndex {
  get size(): number {
    throw new Error('TODO');
  }

  add(id: string, text: string): void {
    throw new Error('TODO');
  }

  remove(id: string): boolean {
    throw new Error('TODO');
  }

  /** L1: AND of plain words. L2: also OR, NOT / -term and "quoted phrases". */
  search(query: string): string[] {
    throw new Error('TODO');
  }

  // L3
  rank(query: string, opts?: { page?: number; pageSize?: number }): SearchPage {
    throw new Error('TODO');
  }
}
