export type MetaValue = string | number | boolean | string[];

export interface Doc {
  id: string;
  text: string;
  metadata: Record<string, MetaValue>;
}

export interface PageInput {
  pageNumber: number;
  text: string;
}

export interface PageSpan {
  page: number;
  start: number;
  end: number;
}

export interface PdfDoc extends Doc {
  pageSpans: PageSpan[];
}

// ---------- L1 ----------

export function normalizeText(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function loadText(id: string, raw: string): Doc {
  return { id, text: normalizeText(raw), metadata: { type: 'text' } };
}

function unquote(s: string): string {
  const m = /^(['"])(.*)\1$/.exec(s);
  return m ? m[2]! : s;
}

function parseValue(raw: string): MetaValue {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    return inner === '' ? [] : inner.split(',').map((x) => unquote(x.trim()));
  }
  return unquote(v);
}

export function parseFrontMatter(raw: string): { data: Record<string, MetaValue>; body: string } {
  const src = raw.replace(/\r\n?/g, '\n');
  if (!src.startsWith('---\n')) return { data: {}, body: src };
  const lines = src.split('\n');
  const close = lines.indexOf('---', 1);
  if (close === -1) throw new Error('unclosed front matter');
  const data: Record<string, MetaValue> = {};
  for (const line of lines.slice(1, close)) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) throw new Error(`bad front matter line: ${line}`);
    data[line.slice(0, colon).trim()] = parseValue(line.slice(colon + 1));
  }
  return { data, body: lines.slice(close + 1).join('\n') };
}

export function loadMarkdown(id: string, raw: string): Doc {
  const { data, body } = parseFrontMatter(raw);
  const text = normalizeText(body);
  const metadata: Record<string, MetaValue> = { ...data, type: 'markdown' };
  if (metadata.title === undefined) {
    const h1 = /^# +(.+)$/m.exec(text);
    if (h1) metadata.title = h1[1]!.trim();
  }
  return { id, text, metadata };
}

// ---------- L2 ----------

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** One pass, so '&amp;lt;' becomes '&lt;' and not '<'. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

const stripTags = (s: string) => s.replace(/<[^>]*>/g, '');
const BLOCK = 'p|div|section|article|header|footer|nav|main|aside|ul|ol|table|tr|blockquote|pre|figure';

export function htmlToText(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|head|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' '); // source newlines are just spaces in HTML

  s = s.replace(/<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi, (_m, _q, href: string, inner: string) => {
    const text = stripTags(inner).trim();
    if (href.startsWith('#') || href.toLowerCase().startsWith('javascript:')) return text;
    if (!text || text === href) return href;
    return `${text} (${href})`;
  });
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_m, level: string, inner: string) => {
    return `\n\n${'#'.repeat(Number(level))} ${stripTags(inner).trim()}\n\n`;
  });
  s = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(new RegExp(`</?(?:${BLOCK})\\b[^>]*>`, 'gi'), '\n')
    .replace(/<\/t[dh]\s*>/gi, ' ');
  s = decodeEntities(stripTags(s));
  return s
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function loadHtml(id: string, html: string): Doc {
  const metadata: Record<string, MetaValue> = { type: 'html' };
  const title = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  if (title) {
    const t = decodeEntities(stripTags(title[1]!)).replace(/\s+/g, ' ').trim();
    if (t) metadata.title = t;
  }
  return { id, text: htmlToText(html), metadata };
}

// ---------- L3 ----------

const lineKey = (line: string) => line.trim().replace(/\d+/g, '#');

/** Index of the first (or last) non-empty line, or -1. */
function edgeLine(lines: string[], fromEnd: boolean): number {
  if (fromEnd) {
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i]!.trim()) return i;
  } else {
    for (let i = 0; i < lines.length; i++) if (lines[i]!.trim()) return i;
  }
  return -1;
}

/** Drop the first or last line if it is the same on every page (digits ignored). */
function dropRepeated(pages: string[][], fromEnd: boolean): void {
  if (pages.length < 3) return;
  const keys = pages.map((lines) => {
    const i = edgeLine(lines, fromEnd);
    return i === -1 ? null : lineKey(lines[i]!);
  });
  const first = keys[0];
  if (first == null || !keys.every((k) => k === first)) return;
  for (const lines of pages) lines.splice(edgeLine(lines, fromEnd), 1);
}

export function loadPdfPages(id: string, pages: PageInput[]): PdfDoc {
  if (pages.length === 0) throw new Error('no pages');
  const seen = new Set<number>();
  for (const p of pages) {
    if (seen.has(p.pageNumber)) throw new Error(`duplicate page ${p.pageNumber}`);
    seen.add(p.pageNumber);
  }
  const sorted = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const lines = sorted.map((p) => p.text.replace(/\r\n?/g, '\n').split('\n'));
  dropRepeated(lines, false); // running headers
  dropRepeated(lines, true); // footers, page numbers like "Page 3 of 10"

  let text = '';
  const pageSpans: PageSpan[] = [];
  sorted.forEach((p, i) => {
    // Re-join words hyphenated across a line break: "infor-\nmation" -> "information".
    const pageText = normalizeText(lines[i]!.join('\n').replace(/(\w)-\n(\w)/g, '$1$2'));
    if (!pageText) return;
    if (text) text += '\n\n';
    pageSpans.push({ page: p.pageNumber, start: text.length, end: text.length + pageText.length });
    text += pageText;
  });
  return { id, text, metadata: { type: 'pdf', pageCount: sorted.length }, pageSpans };
}

/** Page number for a character offset. Separator characters belong to the page before. */
export function pageAt(doc: PdfDoc, offset: number): number {
  if (!Number.isInteger(offset) || offset < 0 || offset >= doc.text.length) throw new RangeError('offset out of range');
  let page = doc.pageSpans[0]!.page;
  for (const s of doc.pageSpans) {
    if (s.start > offset) break;
    page = s.page;
  }
  return page;
}
