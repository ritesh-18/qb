# 078 · Document Loaders: Solution and analysis

## Why interviewers ask this

- **"Garbage in, garbage out" is literally true for RAG.** Many RAG quality problems trace back to ingestion: menu text and cookie banners in chunks, words broken by PDF line wrapping, the same page header embedded 300 times, lost headings. LangChain and LlamaIndex ship dozens of loaders, and products like Unstructured and LlamaParse exist because this part is hard.
- **It tests careful string processing:** line endings, entity decoding order, regular expressions that don't run past their target, and keeping offsets correct.
- **It tests whether you think about the downstream use.** Metadata like `title` and page numbers is what makes filtering (question 019) and citations (question 017) possible later.

**What they expect from a 2-year AI engineer:** robust text and front matter parsing (L1), an HTML cleaner that keeps structure (headings, links, lists) and drops noise (L2), and page-aware PDF merging with header/footer removal and offset mapping for citations (L3). They also expect you to say that production HTML needs a real parser (`parse5`, `cheerio`) and production PDFs need a real extractor (`pdf.js`, `pdfplumber`, or an OCR/layout model for scans). Regular expressions are fine for an interview, not for arbitrary web pages.

## The key idea

A loader has two jobs: **keep the meaning, drop the noise**, and **remember where things came from**.

```
raw page 1                         raw page 2                       merged text                     spans
ACME Annual Report 2024    ┐       ACME Annual Report 2024   ┐      Introduction to our             page 1: [0, 40)
Introduction to our infor- │  →    Revenue grew in the ...   │  →   information systems.            page 2: [42, 74)
mation systems.            │       Page 2 of 3               ┘                                       page 3: [76, 94)
Page 1 of 3                ┘                                        Revenue grew in the ...

                                                                    Outlook is stable.
```

Headings in HTML are turned into markdown `#` lines so a markdown-aware chunker (question 005) can still split by section. Links keep their URLs because "see the docs (https://...)" is useful context for the model.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Text and front matter | Normalise line endings first. A tiny, explicit value grammar. Loud errors for broken front matter. |
| L2 | HTML | Remove invisible content, collapse source whitespace, then insert structural newlines. Decode entities in one pass, at the end. |
| L3 | Pages | Sort, remove repeated first/last lines (digits ignored), fix hyphenation, record page spans while joining. |

### Why collapse whitespace before adding newlines
In HTML, a newline in the source is just a space. If you keep it, a paragraph written across three source lines becomes three lines of text. So first turn all whitespace into single spaces, then add newlines only where the structure (`<p>`, `<br>`, `<li>`, headings) says so.

### Why decode entities last, and once
If you decode `&lt;script&gt;` before removing tags, it becomes a real `<script>` tag and gets removed, or worse, treated as markup. And decoding `&amp;` first and then `&lt;` turns the literal text `&amp;lt;` into `<`. One pass with a single regex, at the very end, avoids both.

### Why "ignore digits" for headers and footers
Footers usually contain the page number, so they differ on every page: "Page 1 of 3", "Page 2 of 3". Replacing digit runs with `#` gives them the same key. Requiring the line to match on **every** page (and at least 3 pages) keeps us from deleting a real first sentence.

### Why record page spans
A chunk produced later has character offsets into `text`. `pageAt` converts them to a page number, so the answer can say "see page 2". Computing spans while joining is cheap and can't drift out of sync.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

function dropRepeated(pages: string[][], fromEnd: boolean): void {
  if (pages.length < 3) return;
  const keys = pages.map((lines) => {
    const i = edgeLine(lines, fromEnd);
    return i === -1 ? null : lineKey(lines[i]!);   // digits -> '#'
  });
  const first = keys[0];
  if (first == null || !keys.every((k) => k === first)) return;
  for (const lines of pages) lines.splice(edgeLine(lines, fromEnd), 1);
}

// while joining pages:
const pageText = normalizeText(lines[i]!.join('\n').replace(/(\w)-\n(\w)/g, '$1$2'));
if (!pageText) return;
if (text) text += '\n\n';
pageSpans.push({ page: p.pageNumber, start: text.length, end: text.length + pageText.length });
text += pageText;
```

The HTML pipeline order matters: remove invisible elements, collapse whitespace, rewrite links (before headings, so a link inside a heading keeps its URL), headings, line-producing tags, strip the remaining tags, decode entities, then tidy lines.

## Complexity

All loaders are O(n) in the input size, with a few regex passes each. `loadPdfPages` adds O(p log p) to sort p pages. `pageAt` is O(p), or O(log p) with binary search over the sorted spans.

## Common mistakes

1. **Forgetting `\r\n`.** Files from Windows produce lines ending in `\r`, and regexes with `$` stop matching.
2. **Keeping script and style contents.** `htmlToText` returns JavaScript and CSS, which then get embedded as "content".
3. **Greedy regexes** like `<script>.*</script>` that delete everything between the first script and the last one. Use lazy `*?`.
4. **Decoding entities in several passes,** which double-decodes `&amp;lt;`.
5. **Dropping link URLs or headings.** The text loses structure that chunking and citations need.
6. **Removing "headers" that appear on only some pages,** which deletes real content.
7. **Hyphen joining that's too eager.** `(\w)-\n(\w)` also joins real compound words split at a line break, like "well-\nknown" → "wellknown". It's a known trade-off. A dictionary check fixes it if it matters.
8. **Losing page boundaries** by joining pages into one string first and trying to find them later.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| normalizeText | Line endings, trailing spaces, blank runs. |
| typed front matter | Numbers, booleans, quoted strings with colons, arrays, comments. |
| title fallback | The first `#` heading becomes the title. |
| broken front matter | Loud failure instead of silently swallowing the document. |
| entities in one pass | `&amp;lt;` stays `&lt;`, and the rupee sign decodes both ways. |
| drops script, style, head, comments | Invisible content never reaches embeddings. |
| headings and paragraphs | Structure is kept, source newlines are ignored. |
| links | URLs kept, anchors and bare URLs handled. |
| lists and `<br>` | Line structure. |
| PDF merge | Sorting, header/footer removal with page numbers, hyphenation. |
| page spans and `pageAt` | Citations can map offsets back to pages. |
| fewer than 3 pages, different first lines | Header removal is conservative. |
| empty pages, validation | Edge cases. |

## How to test

```bash
cd practice/ai
npm test -- 078
npx vitest 078                  # watch mode
npx vitest run 078 -t "L2"      # one level
npm run test:solution -- 078
```

## Follow-up questions to expect

- **"What about scanned PDFs?"** There's no text layer. You need OCR (Tesseract, a cloud OCR service) or a vision-language model, and you should store a confidence score because OCR errors hurt retrieval.
- **"How do you handle tables in PDFs and HTML?"** Detect them and serialise them separately so rows keep their headers (question 079). Flattening a table into a line of words destroys its meaning.
- **"How do you clean real web pages?"** Use a proper HTML parser and a main-content extractor (Mozilla's Readability algorithm is a common choice) to drop navigation, footers and ads before converting to text.
- **"What metadata would you add in production?"** Source URL or path, last modified time, content hash (to skip unchanged documents in incremental ingestion, question 020), language, access-control groups, and section headings for each chunk.
- **"How do you know your loader is good?"** Keep a small set of real documents with expected outputs (golden files) and diff against them on every change. Also measure retrieval quality before and after a loader change.
