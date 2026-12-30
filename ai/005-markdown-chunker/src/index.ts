// Write your solution here. Keep exported names and signatures.

export type Section = {
  heading: string | null; // null for text before the first heading
  level: number; // 1-6, or 0 for the preamble
  path: string[]; // heading texts from the top level down to this one
  content: string;
};

export type MdChunk = {
  heading: string | null;
  level: number;
  path: string[];
  text: string;
  part: number; // 1-based
  totalParts: number;
};

export type TocEntry = { level: number; text: string; anchor: string };

export type RichChunk = MdChunk & { anchor: string; link: string; breadcrumb: string; embedText: string };

export type MarkdownIndex = { title: string; toc: TocEntry[]; chunks: RichChunk[] };

// L1
export function splitByHeadings(md: string): Section[] {
  throw new Error('TODO');
}

// L2
export function splitContent(content: string, maxChars: number): string[] {
  throw new Error('TODO');
}

export function chunkMarkdown(md: string, opts: { maxChars: number }): MdChunk[] {
  throw new Error('TODO');
}

// L3
export function slugify(text: string): string {
  throw new Error('TODO');
}

export function buildIndex(md: string, opts: { maxChars: number; title?: string; url?: string }): MarkdownIndex {
  throw new Error('TODO');
}
