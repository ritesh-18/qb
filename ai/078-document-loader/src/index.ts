// Write your solution here. Keep exported names and signatures.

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
  throw new Error('TODO');
}

export function loadText(id: string, raw: string): Doc {
  throw new Error('TODO');
}

export function parseFrontMatter(raw: string): { data: Record<string, MetaValue>; body: string } {
  throw new Error('TODO');
}

export function loadMarkdown(id: string, raw: string): Doc {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function decodeEntities(s: string): string {
  throw new Error('TODO');
}

export function htmlToText(html: string): string {
  throw new Error('TODO');
}

export function loadHtml(id: string, html: string): Doc {
  throw new Error('TODO');
}

// ---------- L3 ----------

export function loadPdfPages(id: string, pages: PageInput[]): PdfDoc {
  throw new Error('TODO');
}

export function pageAt(doc: PdfDoc, offset: number): number {
  throw new Error('TODO');
}
