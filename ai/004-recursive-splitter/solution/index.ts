export const DEFAULT_SEPARATORS = ['\n\n', '\n', ' ', ''];

export type SplitterOptions = { chunkSize: number; chunkOverlap?: number; separators?: string[] };

export type ChunkKind = 'text' | 'code' | 'table';
export type DocChunk = {
  text: string;
  metadata: Record<string, unknown> & { index: number; kind: ChunkKind; oversized: boolean };
};

function checkSize(n: number, name: string) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`${name} must be a positive integer`);
}

/** Split `text` by the first separator it contains. Returns the separator used and the rest of the list. */
function pickSeparator(text: string, separators: string[]): { sep: string; rest: string[] } | undefined {
  const i = separators.findIndex((s) => s === '' || text.includes(s));
  if (i === -1) return undefined;
  return { sep: separators[i]!, rest: separators.slice(i + 1) };
}

function splitOn(text: string, sep: string): string[] {
  return (sep === '' ? Array.from(text) : text.split(sep)).filter((p) => p !== '');
}

// ---------- L1 ----------

export function splitRecursive(text: string, maxSize: number, separators: string[] = DEFAULT_SEPARATORS): string[] {
  checkSize(maxSize, 'maxSize');
  const rec = (t: string, seps: string[]): string[] => {
    if (t === '') return [];
    if (t.length <= maxSize) return [t];
    const picked = pickSeparator(t, seps);
    if (!picked) {
      // No separator left: hard cut so every piece still fits.
      const out: string[] = [];
      for (let i = 0; i < t.length; i += maxSize) out.push(t.slice(i, i + maxSize));
      return out;
    }
    return splitOn(t, picked.sep).flatMap((p) => rec(p, picked.rest));
  };
  return rec(text, separators);
}

// ---------- L2 ----------

/** Greedily join small pieces with `separator` up to chunkSize, carrying up to chunkOverlap chars forward. */
export function mergeSplits(splits: string[], separator: string, chunkSize: number, chunkOverlap: number): string[] {
  const sepLen = separator.length;
  const docs: string[] = [];
  const current: string[] = [];
  let total = 0;
  const emit = () => {
    const doc = current.join(separator).trim();
    if (doc) docs.push(doc);
  };
  for (const d of splits) {
    const extra = () => d.length + (current.length > 0 ? sepLen : 0);
    if (total + extra() > chunkSize && current.length > 0) {
      emit();
      // Drop pieces from the front until what's left is a valid overlap AND the next piece fits.
      while (total > chunkOverlap || (total + extra() > chunkSize && total > 0)) {
        total -= current[0]!.length + (current.length > 1 ? sepLen : 0);
        current.shift();
      }
    }
    current.push(d);
    total += d.length + (current.length > 1 ? sepLen : 0);
  }
  emit();
  return docs;
}

export class RecursiveSplitter {
  readonly chunkSize: number;
  readonly chunkOverlap: number;
  readonly separators: string[];

  constructor(opts: SplitterOptions) {
    checkSize(opts.chunkSize, 'chunkSize');
    const overlap = opts.chunkOverlap ?? 0;
    if (!Number.isInteger(overlap) || overlap < 0 || overlap >= opts.chunkSize) {
      throw new RangeError('chunkOverlap must be an integer in [0, chunkSize)');
    }
    this.chunkSize = opts.chunkSize;
    this.chunkOverlap = overlap;
    this.separators = opts.separators ?? DEFAULT_SEPARATORS;
  }

  splitText(text: string): string[] {
    return this.split(text, this.separators);
  }

  private split(text: string, seps: string[]): string[] {
    const picked = pickSeparator(text, seps) ?? { sep: '', rest: [] };
    const out: string[] = [];
    let good: string[] = [];
    const flush = () => {
      if (good.length) out.push(...mergeSplits(good, picked.sep, this.chunkSize, this.chunkOverlap));
      good = [];
    };
    for (const piece of splitOn(text, picked.sep)) {
      if (piece.length <= this.chunkSize) {
        good.push(piece);
        continue;
      }
      flush(); // keep order: merge what we have before handling the big piece
      if (picked.rest.length === 0) out.push(piece);
      else out.push(...this.split(piece, picked.rest));
    }
    flush();
    return out;
  }
}

// ---------- L3 ----------

type Block = { kind: ChunkKind; text: string };

/** Cut the document into prose, fenced code and table blocks, line by line. */
export function segmentBlocks(text: string): Block[] {
  const lines = text.split('\n');
  const blocks: Block[] = [];
  let prose: string[] = [];
  const flushProse = () => {
    const t = prose.join('\n');
    if (t.trim()) blocks.push({ kind: 'text', text: t });
    prose = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trimStart();
    if (trimmed.startsWith('```')) {
      flushProse();
      const start = i;
      i++;
      while (i < lines.length && !lines[i]!.trimStart().startsWith('```')) i++;
      // i is the closing fence, or lines.length if the fence never closes
      blocks.push({ kind: 'code', text: lines.slice(start, Math.min(i + 1, lines.length)).join('\n') });
    } else if (trimmed.startsWith('|')) {
      flushProse();
      const start = i;
      while (i + 1 < lines.length && lines[i + 1]!.trimStart().startsWith('|')) i++;
      blocks.push({ kind: 'table', text: lines.slice(start, i + 1).join('\n') });
    } else {
      prose.push(line);
    }
  }
  flushProse();
  return blocks;
}

export function splitDocument(
  text: string,
  opts: SplitterOptions & { metadata?: Record<string, unknown> },
): DocChunk[] {
  const splitter = new RecursiveSplitter(opts);
  const out: DocChunk[] = [];
  const push = (t: string, kind: ChunkKind) =>
    out.push({
      text: t,
      metadata: { ...opts.metadata, index: out.length, kind, oversized: t.length > splitter.chunkSize },
    });
  for (const block of segmentBlocks(text)) {
    if (block.kind === 'text') for (const t of splitter.splitText(block.text)) push(t, 'text');
    else push(block.text, block.kind); // atomic: never split code or tables
  }
  return out;
}
