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

// "## Title ##" -> level 2, "Title". The closing #s must follow a space, so "C#" stays intact.
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^\s*(```|~~~)/;

// ---------- L1 ----------

export function splitByHeadings(md: string): Section[] {
  const sections: Section[] = [];
  const stack: Array<{ level: number; text: string }> = [];
  let current: Omit<Section, 'content'> = { heading: null, level: 0, path: [] };
  let lines: string[] = [];
  let inFence = false;

  const flush = () => {
    const content = lines.join('\n').trim();
    // The preamble is only kept when it has content; real sections are always kept.
    if (current.heading !== null || content) sections.push({ ...current, content });
    lines = [];
  };

  for (const line of md.split(/\r?\n/)) {
    if (FENCE.test(line)) inFence = !inFence;
    const m = inFence ? null : HEADING.exec(line);
    if (!m) { lines.push(line); continue; }
    flush();
    const level = m[1]!.length;
    const text = m[2]!.trim();
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
    stack.push({ level, text });
    current = { heading: text, level, path: stack.map((s) => s.text) };
  }
  flush();
  return sections;
}

// ---------- L2 ----------

/** Cut one long paragraph at whitespace, or hard-cut a word that is longer than max. */
function splitLong(p: string, max: number): string[] {
  const out: string[] = [];
  let rest = p;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(' ', max);
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export function splitContent(content: string, maxChars: number): string[] {
  const paragraphs = content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const p of paragraphs) {
    if (p.length > maxChars) {
      if (cur) { out.push(cur); cur = ''; }
      out.push(...splitLong(p, maxChars));
    } else if (!cur) {
      cur = p;
    } else if (cur.length + 2 + p.length <= maxChars) {
      cur += '\n\n' + p;
    } else {
      out.push(cur);
      cur = p;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function checkMax(maxChars: number) {
  if (!Number.isInteger(maxChars) || maxChars < 1) throw new RangeError('maxChars must be a positive integer');
}

export function chunkMarkdown(md: string, opts: { maxChars: number }): MdChunk[] {
  checkMax(opts.maxChars);
  const out: MdChunk[] = [];
  for (const s of splitByHeadings(md)) {
    const parts = splitContent(s.content, opts.maxChars);
    parts.forEach((text, i) =>
      out.push({ heading: s.heading, level: s.level, path: s.path, text, part: i + 1, totalParts: parts.length }),
    );
  }
  return out;
}

// ---------- L3 ----------

/** GitHub-style anchor: lowercase, drop punctuation, each space becomes '-'. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .replace(/ /g, '-');
}

export function buildIndex(md: string, opts: { maxChars: number; title?: string; url?: string }): MarkdownIndex {
  checkMax(opts.maxChars);
  const sections = splitByHeadings(md);
  const title = opts.title ?? sections.find((s) => s.level === 1)?.heading ?? 'Untitled';
  const url = opts.url ?? '';

  // Anchors are assigned in document order; repeats get -1, -2, ...
  const used = new Map<string, number>();
  const anchors = sections.map((s) => {
    if (s.heading === null) return '';
    const base = slugify(s.heading);
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return n === 0 ? base : `${base}-${n}`;
  });

  const toc: TocEntry[] = [];
  const chunks: RichChunk[] = [];
  sections.forEach((s, i) => {
    const anchor = anchors[i]!;
    if (s.heading !== null) toc.push({ level: s.level, text: s.heading, anchor });
    const crumbs = s.path[0] === title ? s.path : [title, ...s.path];
    const breadcrumb = crumbs.join(' > ');
    const link = anchor ? `${url}#${anchor}` : url;
    const parts = splitContent(s.content, opts.maxChars);
    parts.forEach((text, p) =>
      chunks.push({
        heading: s.heading, level: s.level, path: s.path, text, part: p + 1, totalParts: parts.length,
        anchor, link, breadcrumb, embedText: `${breadcrumb}\n\n${text}`,
      }),
    );
  });
  return { title, toc, chunks };
}
