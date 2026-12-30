# 007 · Text Normalizer for Ingestion

**Topic:** RAG ingestion, data cleaning · **Why it matters:** text extracted from PDFs, web pages and Word files is full of invisible characters, odd spaces, repeated headers and copy-pasted duplicates. Dirty text gives worse embeddings, wasted tokens and duplicate search results.

Build the cleaning step that runs before chunking. Write your code in `src/index.ts`.

```bash
npm test -- 007
npm run test:solution -- 007
```

---

## L1 · Trim, collapse whitespace, NFKC

```ts
normalizeText('Hello\u00A0\u00A0world\t!'); // 'Hello world !'
normalizeText('ＡＢＣ１２３');               // 'ABC123'
normalizeText('a\r\n\r\n\r\n\r\nb');          // 'a\n\nb'
```

- `normalizeLine(line)`, in this order:
  1. Unicode **NFKC** (`line.normalize('NFKC')`). This turns fullwidth letters into ASCII, `ﬁ` into `fi`, a non-breaking space into a normal space, and `e` + combining accent into `é`.
  2. Remove zero-width space `U+200B`, word joiner `U+2060` and BOM `U+FEFF`. **Keep** `U+200C` (ZWNJ) and `U+200D` (ZWJ): Hindi and emoji need them.
  3. Replace every run of whitespace other than `\n` with a single space.
  4. Trim.
- `normalizeText(text)`: convert `\r\n` and `\r` to `\n`, apply `normalizeLine` to every line, replace 3 or more newlines in a row with exactly 2 (at most one blank line), and trim the result.

## L2 · Strip repeated headers and footers

```ts
stripBoilerplate([
  'ACME Corp Confidential\nIntro text.\nPage 1 of 3',
  'ACME Corp Confidential\nSecond page.\nPage 2 of 3',
]); // ['Intro text.', 'Second page.']
```

- `stripBoilerplate(pages: string[], { edgeLines = 3, minFraction = 0.5 } = {}): string[]`.
- A page's **edge zone** is its first `edgeLines` non-blank lines plus its last `edgeLines` non-blank lines.
- A line's **key** is `normalizeLine(line).toLowerCase()` with every run of digits replaced by `#`, so `Page 1 of 3` and `Page 2 of 3` have the same key.
- A key is **boilerplate** if it appears in the edge zone of at least `max(2, ceil(minFraction × pages.length))` pages (count each page once).
- Remove boilerplate lines **only where they appear in an edge zone**. The same text in the middle of a page is kept. Join each page's remaining lines with `\n` and trim.
- With fewer than 2 pages, return a copy of the input unchanged.
- `edgeLines` must be an integer ≥ 1 and `minFraction` in `(0, 1]`, otherwise `RangeError`.

## L3 · Near-duplicate lines, code blocks preserved

- `jaccard(a: Set<string>, b: Set<string>)`: `|a ∩ b| / |a ∪ b|`, and `1` when both are empty.
- `dedupeLines(text, { threshold = 0.9, minLength = 10 } = {})`:
  - Walk the lines in order. A line whose trimmed start begins with ```` ``` ```` or `~~~` toggles a code fence. Fence lines and lines inside fences are always kept and never compared.
  - Lines whose trimmed length is below `minLength` (including blank lines) are always kept.
  - For other lines, build the set of character **trigrams** (3-character substrings) of the trimmed line, lowercased, with whitespace runs collapsed to one space. Drop the line if its Jaccard similarity with any **earlier kept** line is `>= threshold`. Otherwise keep it.
  - `threshold` must be in `(0, 1]`, otherwise `RangeError`.
- `normalizeDocument(pages, opts?)` runs the full pipeline and returns one string:
  1. `stripBoilerplate(pages, opts)`, then join pages with `\n\n` and convert line endings to `\n`.
  2. Apply `normalizeLine` to every line **outside** code fences. Fence lines are trimmed. Lines inside fences are not changed at all (indentation and double spaces survive).
  3. `dedupeLines(..., opts)`.
  4. Outside code fences, drop any blank line that directly follows another blank line. Trim the result.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
