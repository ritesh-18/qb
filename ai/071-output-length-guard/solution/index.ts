// Reference solution: post-processing LLM output (truncate, stop sequences, markdown, format).

// ---------- L1 ----------

const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'vs', 'e.g', 'i.e']);
const ELLIPSIS = '…';

/** End offsets (exclusive) of every sentence in the text. */
function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  for (const m of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)/g)) {
    const punctAt = m.index!;
    if (m[0].startsWith('.') && !m[0].startsWith('..')) {
      const word = /([A-Za-z.]+)$/.exec(text.slice(0, punctAt))?.[1]?.toLowerCase();
      if (word && ABBREVIATIONS.has(word)) continue; // "Dr." or "e.g." is not the end of a sentence
    }
    ends.push(punctAt + m[0].length);
  }
  return ends;
}

export function truncateAtSentence(text: string, maxChars: number): string {
  if (!Number.isInteger(maxChars) || maxChars < 1) throw new RangeError('maxChars must be a positive integer');
  if (text.length <= maxChars) return text;

  // 1. the longest prefix that ends a sentence
  const fit = sentenceEnds(text).filter((e) => e <= maxChars);
  if (fit.length > 0) {
    const cut = text.slice(0, fit[fit.length - 1]).trimEnd();
    if (cut.length > 0) return cut;
  }

  // 2. the last whole word, plus an ellipsis (which takes one character)
  const room = maxChars - 1;
  const lastSpace = text.slice(0, room + 1).search(/\s\S*$/);
  if (lastSpace > 0) {
    const cut = text.slice(0, lastSpace).trimEnd();
    if (cut.length > 0) return cut + ELLIPSIS;
  }

  // 3. hard cut, never splitting a surrogate pair (emoji)
  let end = room;
  const code = text.charCodeAt(end - 1);
  if (end > 0 && code >= 0xd800 && code <= 0xdbff) end--;
  return text.slice(0, end) + ELLIPSIS;
}

// ---------- L2 ----------

export function stripStopSequences(text: string, stops: string[]): { text: string; stopped: string | null } {
  let best = -1;
  let stopped: string | null = null;
  for (const s of stops) {
    if (!s) continue;
    const i = text.indexOf(s);
    if (i === -1) continue;
    if (best === -1 || i < best || (i === best && s.length > stopped!.length)) {
      best = i;
      stopped = s;
    }
  }
  return stopped === null ? { text, stopped } : { text: text.slice(0, best), stopped };
}

export type MarkdownFix =
  | 'removed-empty-bullet'
  | 'removed-incomplete-link'
  | 'removed-dangling-bold'
  | 'removed-dangling-backtick'
  | 'closed-code-fence';

/** [start, end) ranges covered by ``` fenced blocks; an unclosed block runs to the end. */
function fencedRanges(text: string): { ranges: Array<[number, number]>; open: boolean } {
  const ranges: Array<[number, number]> = [];
  let openAt = -1;
  for (const m of text.matchAll(/^[ \t]*```/gm)) {
    if (openAt === -1) openAt = m.index!;
    else {
      const lineEnd = text.indexOf('\n', m.index!);
      ranges.push([openAt, lineEnd === -1 ? text.length : lineEnd]);
      openAt = -1;
    }
  }
  if (openAt !== -1) ranges.push([openAt, text.length]);
  return { ranges, open: openAt !== -1 };
}

export function fixDanglingMarkdown(input: string): { text: string; fixes: MarkdownFix[] } {
  const fixes: MarkdownFix[] = [];
  let text = input.trimEnd();

  const emptyBullet = /(?:^|\n)[ \t]*(?:[-*+]|\d+[.)])[ \t]*$/; // a last line that is only "-" or "3."
  if (emptyBullet.test(text)) {
    text = text.replace(emptyBullet, '').trimEnd();
    fixes.push('removed-empty-bullet');
  }

  const link = /\[([^\]\n]*)\]\([^)\s]*$/;
  if (link.test(text)) {
    text = text.replace(link, '$1');
    fixes.push('removed-incomplete-link');
  }

  const { ranges, open } = fencedRanges(text);
  const inCode = (i: number) => ranges.some(([s, e]) => i >= s && i < e);

  const bold: number[] = [];
  for (let i = 0; i < text.length - 1; i++) {
    if (text[i] === '*' && text[i + 1] === '*' && !inCode(i)) {
      bold.push(i);
      i++;
    }
  }
  if (bold.length % 2 === 1) {
    const at = bold[bold.length - 1]!;
    text = text.slice(0, at) + text.slice(at + 2);
    fixes.push('removed-dangling-bold');
  }

  // Recompute ranges: removing ** may have shifted positions.
  const { ranges: r2 } = fencedRanges(text);
  const inCode2 = (i: number) => r2.some(([s, e]) => i >= s && i < e);
  const ticks: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '`' && text[i - 1] !== '`' && text[i + 1] !== '`' && !inCode2(i)) ticks.push(i);
  }
  if (ticks.length % 2 === 1) {
    const at = ticks[ticks.length - 1]!;
    text = text.slice(0, at) + text.slice(at + 1);
    fixes.push('removed-dangling-backtick');
  }

  if (open) {
    text += '\n```';
    fixes.push('closed-code-fence');
  }
  return { text, fixes };
}

export type CleanFix = MarkdownFix | 'stripped-stop-sequence' | 'truncated';

export function cleanOutput(
  text: string,
  opts: { stopSequences?: string[]; maxChars?: number } = {},
): { text: string; fixes: CleanFix[] } {
  const fixes: CleanFix[] = [];
  let out = text;
  if (opts.stopSequences) {
    const r = stripStopSequences(out, opts.stopSequences);
    if (r.stopped !== null) fixes.push('stripped-stop-sequence');
    out = r.text;
  }
  if (opts.maxChars !== undefined) {
    const t = truncateAtSentence(out, opts.maxChars);
    if (t !== out) fixes.push('truncated');
    out = t;
  }
  // markdown repair last: truncation is what usually leaves things dangling
  const md = fixDanglingMarkdown(out);
  return { text: md.text, fixes: [...fixes, ...md.fixes] };
}

// ---------- L3 ----------

export type FormatSpec =
  | { kind: 'bullets'; min?: number; max?: number }
  | { kind: 'json'; requiredKeys: string[]; allowExtraKeys?: boolean };

export type FormatReport = { ok: boolean; text: string; fixes: string[]; problems: string[] };

export function enforceFormat(text: string, spec: FormatSpec): FormatReport {
  return spec.kind === 'bullets' ? enforceBullets(text, spec) : enforceJson(text, spec);
}

function enforceBullets(text: string, spec: { min?: number; max?: number }): FormatReport {
  const { min, max } = spec;
  if ((min !== undefined && min < 0) || (max !== undefined && max < 1) || (min !== undefined && max !== undefined && min > max)) {
    throw new RangeError('invalid bullet limits');
  }
  const fixes: string[] = [];
  const problems: string[] = [];
  const items: string[] = [];
  let dropped = false;
  let normalized = false;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const m = /^\s*(?:[-*+•]|\d+[.)])\s+(.*\S)\s*$/.exec(line);
    if (!m) {
      dropped = true; // preamble like "Here are the points:"
      continue;
    }
    if (!/^- \S/.test(line) || line !== line.trimEnd()) normalized = true;
    items.push(m[1]!);
  }
  if (dropped) fixes.push('removed-non-bullet-lines');
  if (normalized) fixes.push('normalized-bullets');
  if (max !== undefined && items.length > max) {
    items.length = max;
    fixes.push('trimmed-bullets');
  }
  if (items.length === 0) problems.push('no-bullets');
  else if (min !== undefined && items.length < min) problems.push('too-few-bullets');
  return { ok: problems.length === 0, text: items.map((i) => `- ${i}`).join('\n'), fixes, problems };
}

function enforceJson(text: string, spec: { requiredKeys: string[]; allowExtraKeys?: boolean }): FormatReport {
  const fixes: string[] = [];
  const problems: string[] = [];
  let body = text.trim();

  const fence = /^```[a-zA-Z]*\s*\n?([\s\S]*?)\n?```$/.exec(body);
  if (fence) {
    body = fence[1]!.trim();
    fixes.push('removed-code-fence');
  }
  if (!body.startsWith('{') || !body.endsWith('}')) {
    const s = body.indexOf('{');
    const e = body.lastIndexOf('}');
    if (s === -1 || e < s) return { ok: false, text, fixes, problems: ['invalid-json'] };
    body = body.slice(s, e + 1);
    fixes.push('extracted-json');
  }

  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    const repaired = body.replace(/,\s*([}\]])/g, '$1'); // most common LLM slip: trailing commas
    try {
      value = JSON.parse(repaired);
      fixes.push('removed-trailing-commas');
    } catch {
      return { ok: false, text, fixes, problems: ['invalid-json'] };
    }
  }
  const obj = value as Record<string, unknown>; // body starts with '{', so it parsed to an object
  for (const k of spec.requiredKeys) if (!(k in obj)) problems.push(`missing-key:${k}`);
  if (spec.allowExtraKeys === false) {
    const extra = Object.keys(obj).filter((k) => !spec.requiredKeys.includes(k));
    if (extra.length > 0) {
      for (const k of extra) delete obj[k];
      fixes.push('removed-extra-keys');
    }
  }
  return { ok: problems.length === 0, text: JSON.stringify(obj), fixes, problems };
}
