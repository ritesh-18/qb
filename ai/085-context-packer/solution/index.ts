export type Chunk = { id: string; source: string; text: string; score: number; start: number; end: number };

export type PackOptions = {
  countTokens: (text: string) => number;
  dedupe?: boolean;
  order?: 'score' | 'source' | 'edges';
  overheadPerChunk?: number;
};

export type Packed = { chunks: Chunk[]; usedTokens: number; dropped: string[] };

export type Citation = { id: string; source: string; start: number; end: number };

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const overlaps = (a: Chunk, b: Chunk) => a.source === b.source && a.start < b.end && b.start < a.end;

/** Best first, then worst in the middle: [r0, r2, r4, ..., r3, r1]. */
function edgesOrder<T>(ranked: T[]): T[] {
  const left: T[] = [];
  const right: T[] = [];
  ranked.forEach((x, i) => (i % 2 === 0 ? left.push(x) : right.unshift(x)));
  return [...left, ...right];
}

function sourceOrder(ranked: Chunk[]): Chunk[] {
  const groups = new Map<string, Chunk[]>(); // insertion order = rank of each source's best chunk
  for (const c of ranked) {
    const g = groups.get(c.source) ?? [];
    g.push(c);
    groups.set(c.source, g);
  }
  return [...groups.values()].flatMap((g) => [...g].sort((a, b) => a.start - b.start));
}

export function pack(chunks: Chunk[], budget: number, opts: PackOptions): Packed {
  if (!Number.isInteger(budget) || budget < 0) throw new RangeError('budget must be a non-negative integer');
  const overhead = opts.overheadPerChunk ?? 0;
  const ids = new Set<string>();
  for (const c of chunks) {
    if (ids.has(c.id)) throw new Error(`duplicate id: ${c.id}`);
    ids.add(c.id);
  }
  const ranked = [...chunks].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const selected: Chunk[] = [];
  const seenText = new Set<string>();
  const dropped: string[] = [];
  let used = 0;
  for (const c of ranked) {
    if (opts.dedupe && (seenText.has(norm(c.text)) || selected.some((s) => overlaps(s, c)))) {
      dropped.push(c.id); // a duplicate costs nothing and adds nothing
      continue;
    }
    const cost = opts.countTokens(c.text) + overhead;
    if (used + cost > budget) {
      dropped.push(c.id); // keep going: a smaller, lower-ranked chunk may still fit
      continue;
    }
    used += cost;
    selected.push(c);
    seenText.add(norm(c.text));
  }

  const order = opts.order ?? 'score';
  const out = order === 'edges' ? edgesOrder(selected) : order === 'source' ? sourceOrder(selected) : selected;
  return { chunks: out, usedTokens: used, dropped };
}

export function buildContext(
  chunks: Chunk[],
  budget: number,
  opts: PackOptions,
): { text: string; citations: Record<number, Citation>; usedTokens: number } {
  const packed = pack(chunks, budget, opts);
  const citations: Record<number, Citation> = {};
  const blocks = packed.chunks.map((c, i) => {
    citations[i + 1] = { id: c.id, source: c.source, start: c.start, end: c.end };
    return `[${i + 1}] ${c.text}`;
  });
  return { text: blocks.join('\n\n'), citations, usedTokens: packed.usedTokens };
}

export function resolveCitations(
  answer: string,
  citations: Record<number, Citation>,
): { cited: Citation[]; sources: string[]; unknown: number[] } {
  const seen = new Set<number>();
  const cited: Citation[] = [];
  const unknown: number[] = [];
  for (const m of answer.matchAll(/\[(\d+)\]/g)) {
    const n = Number(m[1]);
    if (seen.has(n)) continue;
    seen.add(n);
    const c = citations[n];
    if (c) cited.push(c);
    else unknown.push(n);
  }
  const sources = [...new Set(cited.map((c) => c.source))];
  return { cited, sources, unknown };
}
