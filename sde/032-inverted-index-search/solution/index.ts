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

/** Lowercase, then keep runs of letters and digits. "Hello, World-2!" -> ["hello", "world", "2"] */
export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

interface Clause {
  words: string[]; // one word = term, several = phrase
  negate: boolean;
}

/** Split a query into OR-groups of clauses. */
function parseQuery(query: string): Clause[][] {
  const groups: Clause[][] = [[]];
  let negateNext = false;
  for (const m of query.matchAll(/(-?)"([^"]*)"|(\S+)/g)) {
    const phrase = m[2];
    let raw = m[3];
    if (raw === 'OR') {
      groups.push([]);
      negateNext = false;
      continue;
    }
    if (raw === 'NOT') {
      negateNext = true;
      continue;
    }
    let negate = negateNext || m[1] === '-';
    negateNext = false;
    if (raw !== undefined && raw.startsWith('-') && raw.length > 1) {
      negate = true;
      raw = raw.slice(1);
    }
    const words = tokenize(phrase ?? raw ?? '');
    if (words.length > 0) groups[groups.length - 1]!.push({ words, negate });
  }
  return groups.filter((g) => g.length > 0);
}

export class SearchIndex {
  // id -> tokens. Map keeps insertion order, which is our default result order.
  private readonly docs = new Map<string, string[]>();
  // term -> (docId -> positions of the term in that doc)
  private readonly postings = new Map<string, Map<string, number[]>>();

  get size(): number {
    return this.docs.size;
  }

  add(id: string, text: string): void {
    if (this.docs.has(id)) this.remove(id);
    const tokens = tokenize(text);
    this.docs.set(id, tokens);
    tokens.forEach((term, pos) => {
      let byDoc = this.postings.get(term);
      if (!byDoc) this.postings.set(term, (byDoc = new Map()));
      let positions = byDoc.get(id);
      if (!positions) byDoc.set(id, (positions = []));
      positions.push(pos);
    });
  }

  remove(id: string): boolean {
    const tokens = this.docs.get(id);
    if (!tokens) return false;
    for (const term of new Set(tokens)) {
      const byDoc = this.postings.get(term)!;
      byDoc.delete(id);
      if (byDoc.size === 0) this.postings.delete(term);
    }
    this.docs.delete(id);
    return true;
  }

  search(query: string): string[] {
    const matched = this.evaluate(parseQuery(query));
    return [...this.docs.keys()].filter((id) => matched.has(id));
  }

  rank(query: string, opts: { page?: number; pageSize?: number } = {}): SearchPage {
    const page = opts.page ?? 1;
    const pageSize = opts.pageSize ?? 10;
    if (!Number.isInteger(page) || page < 1) throw new RangeError('page must be an integer >= 1');
    if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError('pageSize must be an integer >= 1');

    const groups = parseQuery(query);
    const matched = this.evaluate(groups);
    const terms = new Set(groups.flat().filter((c) => !c.negate).flatMap((c) => c.words));
    const n = this.docs.size;

    const hits: RankedHit[] = [];
    for (const [id, tokens] of this.docs) {
      if (!matched.has(id)) continue;
      let score = 0;
      for (const term of terms) {
        const byDoc = this.postings.get(term);
        const count = byDoc?.get(id)?.length ?? 0;
        if (!byDoc || count === 0) continue;
        const tf = count / tokens.length;
        const idf = Math.log(1 + n / byDoc.size);
        score += tf * idf;
      }
      hits.push({ id, score });
    }
    // Array.prototype.sort is stable, so equal scores keep insertion order.
    hits.sort((a, b) => b.score - a.score);

    const start = (page - 1) * pageSize;
    return {
      results: hits.slice(start, start + pageSize),
      total: hits.length,
      page,
      pageSize,
      totalPages: Math.ceil(hits.length / pageSize),
    };
  }

  private evaluate(groups: Clause[][]): Set<string> {
    const result = new Set<string>();
    for (const group of groups) {
      const positives = group.filter((c) => !c.negate);
      const negatives = group.filter((c) => c.negate);
      // Start from the smallest positive set (cheapest intersection), or from all docs.
      let current: Set<string>;
      if (positives.length === 0) {
        current = new Set(this.docs.keys());
      } else {
        const sets = positives.map((c) => this.matchClause(c)).sort((a, b) => a.size - b.size);
        current = sets[0]!;
        for (const s of sets.slice(1)) current = new Set([...current].filter((id) => s.has(id)));
      }
      for (const c of negatives) for (const id of this.matchClause(c)) current.delete(id);
      for (const id of current) result.add(id);
    }
    return result;
  }

  private matchClause(clause: Clause): Set<string> {
    const [first, ...rest] = clause.words;
    const firstPostings = this.postings.get(first!);
    if (!firstPostings) return new Set();
    if (rest.length === 0) return new Set(firstPostings.keys());

    const out = new Set<string>();
    for (const [id, positions] of firstPostings) {
      const restPositions: Set<number>[] = [];
      let allPresent = true;
      for (const w of rest) {
        const p = this.postings.get(w)?.get(id);
        if (!p) {
          allPresent = false;
          break;
        }
        restPositions.push(new Set(p));
      }
      if (!allPresent) continue;
      // The phrase matches if word i appears at start + i for every i.
      if (positions.some((start) => restPositions.every((set, i) => set.has(start + i + 1)))) out.add(id);
    }
    return out;
  }
}
