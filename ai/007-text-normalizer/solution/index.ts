export type BoilerplateOptions = { edgeLines?: number; minFraction?: number };
export type DedupeOptions = { threshold?: number; minLength?: number };

const FENCE = /^\s*(```|~~~)/;

// ---------- L1 ----------

/** NFKC, drop zero-width characters, collapse horizontal whitespace, trim. */
export function normalizeLine(line: string): string {
  return line
    .normalize('NFKC') // fullwidth → ASCII, ligatures → letters, NBSP → space, composes accents
    .replace(/[\u200B\u2060\uFEFF]/g, '') // zero-width space, word joiner, BOM (NOT ZWJ/ZWNJ: they carry meaning)
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(normalizeLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- L2 ----------

/** Lines that differ only by numbers ("Page 3 of 10") share a key. */
const boilerKey = (line: string) => normalizeLine(line).toLowerCase().replace(/\d+/g, '#');

/** Indexes of the first and last `n` non-blank lines. */
function edgeIndexes(lines: string[], n: number): Set<number> {
  const nonBlank = lines.flatMap((l, i) => (l.trim() ? [i] : []));
  return new Set([...nonBlank.slice(0, n), ...nonBlank.slice(-n)]);
}

export function stripBoilerplate(pages: string[], opts: BoilerplateOptions = {}): string[] {
  const edgeLines = opts.edgeLines ?? 3;
  const minFraction = opts.minFraction ?? 0.5;
  if (!Number.isInteger(edgeLines) || edgeLines < 1) throw new RangeError('edgeLines must be a positive integer');
  if (!(minFraction > 0 && minFraction <= 1)) throw new RangeError('minFraction must be in (0, 1]');
  if (pages.length < 2) return [...pages];

  const split = pages.map((p) => p.replace(/\r\n?/g, '\n').split('\n'));
  const edges = split.map((lines) => edgeIndexes(lines, edgeLines));

  // How many pages have this key somewhere in their edge zone (counted once per page).
  const pageCount = new Map<string, number>();
  split.forEach((lines, p) => {
    const keys = new Set([...edges[p]!].map((i) => boilerKey(lines[i]!)));
    for (const k of keys) pageCount.set(k, (pageCount.get(k) ?? 0) + 1);
  });
  const needed = Math.max(2, Math.ceil(minFraction * pages.length));

  return split.map((lines, p) =>
    lines
      .filter((line, i) => !(edges[p]!.has(i) && (pageCount.get(boilerKey(line)) ?? 0) >= needed))
      .join('\n')
      .trim(),
  );
}

// ---------- L3 ----------

function trigrams(s: string): Set<string> {
  const t = s.toLowerCase().replace(/\s+/g, ' ');
  const out = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function dedupeLines(text: string, opts: DedupeOptions = {}): string {
  const threshold = opts.threshold ?? 0.9;
  const minLength = opts.minLength ?? 10;
  if (!(threshold > 0 && threshold <= 1)) throw new RangeError('threshold must be in (0, 1]');
  const kept: Array<Set<string>> = [];
  const out: string[] = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) { inFence = !inFence; out.push(line); continue; }
    const trimmed = line.trim();
    if (inFence || trimmed.length < minLength) { out.push(line); continue; } // code, blanks, short lines
    const grams = trigrams(trimmed);
    if (kept.some((k) => jaccard(k, grams) >= threshold)) continue; // near-duplicate of an earlier line
    kept.push(grams);
    out.push(line);
  }
  return out.join('\n');
}

/** Drop a blank line that follows another blank line, outside code fences. */
function collapseBlankLines(lines: string[]): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const line of lines) {
    if (FENCE.test(line)) inFence = !inFence;
    if (!inFence && line === '' && out.length > 0 && out[out.length - 1] === '') continue;
    out.push(line);
  }
  return out;
}

export function normalizeDocument(pages: string[], opts: BoilerplateOptions & DedupeOptions = {}): string {
  const joined = stripBoilerplate(pages, opts).join('\n\n').replace(/\r\n?/g, '\n');
  let inFence = false;
  const lines = joined.split('\n').map((line) => {
    if (FENCE.test(line)) { inFence = !inFence; return line.trim(); }
    return inFence ? line : normalizeLine(line); // code keeps its exact whitespace
  });
  const deduped = dedupeLines(lines.join('\n'), opts).split('\n');
  return collapseBlankLines(deduped).join('\n').trim();
}
