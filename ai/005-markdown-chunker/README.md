# 005 · Markdown-Aware Chunker

**Topic:** RAG ingestion, document structure · **Why it matters:** documentation, wikis and READMEs are written in Markdown. Their headings are free, high-quality structure: they tell you where topics start and what each chunk is about.

Split Markdown by headings, enforce a size limit inside each section, and enrich every chunk with a breadcrumb, a table of contents and a link anchor. Write your code in `src/index.ts`.

```bash
npm test -- 005
npm run test:solution -- 005
```

---

## L1 · Split by headings

```ts
splitByHeadings('Intro\n# Guide\nHi\n## Install\nRun it');
// [
//   { heading: null,      level: 0, path: [],                   content: 'Intro' },
//   { heading: 'Guide',   level: 1, path: ['Guide'],            content: 'Hi' },
//   { heading: 'Install', level: 2, path: ['Guide', 'Install'], content: 'Run it' },
// ]
```

- `splitByHeadings(md): Section[]` with `Section = { heading: string | null; level: number; path: string[]; content: string }`.
- A heading is a line of 1 to 6 `#`, then **at least one space or tab**, then the text. An optional closing run of `#` is removed only if a space comes before it (`## Usage ##` → `Usage`, `## C# tips` → `C# tips`). `#hashtag` is not a heading.
- Lines inside fenced code blocks (lines starting with ```` ``` ```` or `~~~`, optionally indented, toggle the fence) are never headings.
- `path` is the list of heading texts from the top level down to this heading. A new heading removes every heading at its own level or deeper from the path first.
- `content` is the lines between this heading and the next one, joined with `\n` and trimmed.
- Text before the first heading is a preamble section (`heading: null`, `level: 0`, `path: []`), included **only** if its content isn't empty. Real headings are always included, even with empty content. Empty input gives `[]`.

## L2 · Size limit inside sections

- `splitContent(content, maxChars): string[]`:
  - Split the content into paragraphs on blank lines (`/\n\s*\n/`), trim them, and drop empty ones.
  - Pack paragraphs greedily, joined by `\n\n`, while the joined length stays `<= maxChars`.
  - A paragraph longer than `maxChars` is emitted on its own (after flushing the current pack), split at the **last space at or before position `maxChars`**. If there's no such space, hard-cut at `maxChars`. Trim each piece.
- `chunkMarkdown(md, { maxChars }): MdChunk[]`, where `MdChunk = { heading, level, path, text, part, totalParts }`. Every section is split separately, so a chunk **never** mixes two sections. `part` is 1-based, and `totalParts` is the number of chunks in that section. Sections with empty content produce no chunks.
- `maxChars` must be an integer ≥ 1, otherwise `RangeError`.

## L3 · Breadcrumbs, table of contents and anchors

```ts
type RichChunk = MdChunk & { anchor: string; link: string; breadcrumb: string; embedText: string };
buildIndex(md, { maxChars, title?, url? }): { title: string; toc: TocEntry[]; chunks: RichChunk[] };
```

- `slugify(text)`: GitHub style. Lowercase, remove every character that isn't a letter, mark, number, space, `_` or `-` (use Unicode classes `\p{L}\p{M}\p{N}`, so Hindi survives), then replace **each** space with `-`.
- Anchors are given in document order. If a slug was already used, add `-1`, `-2`, ... (`faq`, `faq-1`). The preamble's anchor is `''`.
- `toc`: one `{ level, text, anchor }` per heading, in order, including headings with no content.
- `title`: `opts.title`, else the text of the first level-1 heading, else `'Untitled'`.
- For each chunk: `breadcrumb` is `[title, ...path].join(' > ')`, except that the title isn't repeated when `path[0] === title`. The preamble's breadcrumb is just the title. `embedText` is `` `${breadcrumb}\n\n${text}` ``. `link` is `` `${url}#${anchor}` `` (with `url` defaulting to `''`), or just `url` when the anchor is empty.
- Validate `maxChars` as in L2.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
