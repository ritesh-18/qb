# 078 · Document Loaders

**Topic:** RAG ingestion · **Why it matters:** retrieval quality is capped by the text you put in. Navigation menus, script code, broken words and repeated page headers all end up in chunks and embeddings unless the loader removes them.

Write loaders that turn plain text, markdown, HTML and PDF-like pages into clean `Doc` objects with useful metadata. Write your code in `src/index.ts`.

```bash
npm test -- 078
npm run test:solution -- 078
```

```ts
type MetaValue = string | number | boolean | string[];
interface Doc { id: string; text: string; metadata: Record<string, MetaValue> }
```

---

## L1 · Plain text and markdown front matter

```ts
loadMarkdown('gst.md', '---\ntitle: GST Guide\ntags: [tax, india]\n---\n# Intro\n...');
// { id: 'gst.md', text: '# Intro\n...', metadata: { title: 'GST Guide', tags: ['tax', 'india'], type: 'markdown' } }
```

- `normalizeText(s)`: turn `\r\n` and `\r` into `\n`, remove spaces and tabs at the end of each line, collapse 3 or more newlines into 2, and trim the result.
- `loadText(id, raw)` returns `{ id, text: normalizeText(raw), metadata: { type: 'text' } }`.
- `parseFrontMatter(raw)` returns `{ data, body }`.
  - Front matter exists only if the text (after fixing line endings) starts with a line `---`. It ends at the next line that is exactly `---`. If there's no closing line, throw an `Error` containing `"front matter"`. Without front matter, return `{ data: {}, body: raw }`.
  - Each line is `key: value`, split at the **first** colon. Blank lines and lines starting with `#` are skipped. A line with no key or no colon throws an `Error` containing `"front matter"`.
  - Values: `true`/`false` → boolean; integers and decimals like `3`, `-2`, `18.5` → number; `[a, b, "c"]` → string array (items trimmed, quotes removed, `[]` is empty); `"..."` or `'...'` → the string inside; anything else → the trimmed string.
  - `body` is everything after the closing `---` line.
- `loadMarkdown(id, raw)`: text is `normalizeText(body)`. Metadata is the front matter plus `type: 'markdown'`. If there's no `title`, use the first `# ` heading in the text, if any.

## L2 · HTML to text

- `decodeEntities(s)` decodes `&amp; &lt; &gt; &quot; &apos; &nbsp;` (to a space) and numeric entities `&#8377;` and `&#x20B9;`, in **one pass**, so `&amp;lt;` becomes `&lt;`, not `<`. Unknown entities stay as they are.
- `htmlToText(html)`:
  1. Remove comments and the **contents** of `script`, `style`, `head`, `noscript` and `template` elements.
  2. Treat all source whitespace (including newlines) as a single space.
  3. Links `<a href="u">text</a>` become `text (u)`. If the text is empty or equal to `u`, output just `u`. Links to `#...` or `javascript:` become just the text.
  4. Headings `<hN>text</hN>` become a line `#…# text` (N hashes) with a blank line before and after.
  5. `<br>` becomes a newline. Each `<li>` starts a new line with `- `. Block elements (`p, div, section, article, header, footer, nav, main, aside, ul, ol, table, tr, blockquote, pre, figure`) start and end lines.
  6. Remove remaining tags, decode entities, trim each line and collapse runs of spaces, collapse 3+ newlines to 2, and trim.
- `loadHtml(id, html)`: text from `htmlToText`, metadata `{ type: 'html', title }` where `title` comes from `<title>` (decoded and trimmed), and is left out if there's no title.

## L3 · PDF-like pages, merged with page numbers

```ts
interface PageInput { pageNumber: number; text: string }
interface PageSpan { page: number; start: number; end: number }
interface PdfDoc extends Doc { pageSpans: PageSpan[] }
```

- `loadPdfPages(id, pages)`:
  - No pages throws `"no pages"`. A repeated `pageNumber` throws `"duplicate page"`. Pages may arrive in any order: sort them by `pageNumber`.
  - **Running headers and footers:** with 3 or more pages, if the first non-empty line of **every** page is the same once digits are ignored (replace each run of digits with `#`), remove it from every page. Then do the same for the last non-empty line. That removes "ACME Report 2024" headers and "Page 3 of 10" footers.
  - **Hyphenation:** join a word split across a line break: `infor-\nmation` → `information` (a word character, `-`, a newline, a word character).
  - Each page's text is then `normalizeText`-ed. Empty pages are skipped. Pages are joined with `\n\n`.
  - `pageSpans` holds, for each non-empty page, its `start` and `end` offsets in `text`, so `text.slice(start, end)` is that page's text.
  - `metadata` is `{ type: 'pdf', pageCount }`, where `pageCount` counts all input pages.
- `pageAt(doc, offset)` returns the page number for a character offset (separator characters belong to the page before). An offset outside `[0, text.length)` throws `RangeError`. This is what lets a RAG answer cite "page 2".

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
