# 079 · Table to Text for RAG

**Topic:** RAG ingestion, chunking · **Why it matters:** pricing pages, spec sheets and financial reports keep their facts in tables. A normal text chunker cuts tables in half and separates values from their column names, so the retriever finds "499" with no idea what it means.

Parse markdown tables, serialise rows for embedding, and split large tables into chunks that each keep the header. Write your code in `src/index.ts`.

```bash
npm test -- 079
npm run test:solution -- 079
```

```ts
interface Table { headers: string[]; rows: string[][] }
```

---

## L1 · Parse markdown tables to rows

```ts
parseMarkdownTable(`
| Plan | Price (INR) |
|------|------:|
| Pro  | 499 |`);
// { headers: ['Plan', 'Price (INR)'], rows: [['Pro', '499']] }
```

- `splitRow(line)` splits one table line into trimmed cells. The leading and trailing `|` are optional. `\|` is a literal pipe inside a cell, not a separator. Empty cells are kept as `''`.
- `parseMarkdownTable(md)`:
  - Ignore blank lines and surrounding whitespace.
  - Line 1 is the header. Line 2 must be a **separator row**: every cell matches `---`, `:--`, `--:` or `:-:` (one or more dashes, optional colons). If it's missing, or has a different number of cells from the header, throw an `Error` containing `"separator"`.
  - Every other line is a row. A row with fewer cells than the header is padded with `''`. A row with more cells throws a `RangeError`.
  - A header and separator with no rows is a valid table with `rows: []`.
- `extractTables(markdown)` returns every table in a document, in order. A table starts at a line containing `|` that is followed by a separator line, and continues while lines contain `|` and aren't blank. Other text is ignored.

## L2 · Row-wise serialization with headers

The idea: embed each row as a self-contained sentence, so a question like "how much is the Pro plan?" matches a text that contains both "Pro" and "Price".

- `uniqueHeaders(headers)`: a blank header at position `i` becomes `Column i+1` (1-based). A repeated name gets a suffix: `Name`, `Name (2)`, `Name (3)`.
- `serializeRows(table, { tableName? })` returns one string per row: `Header: value` pairs joined by `'; '`, using `uniqueHeaders`. Empty (or whitespace-only) cells are left out. Rows where every cell is empty are skipped. With `tableName`, each string starts with `tableName + ' | '`.

```
'Plan: Pro; Price (INR): 499; Users: 5'
'Indian states | State: Karnataka; Capital: Bengaluru'
```

## L3 · Chunk large tables, keeping the header in every chunk

- `toMarkdown(headers, rows)` writes `| a | b |`, then `| --- | --- |`, then one line per row in the same format, joined by `\n`. A `|` inside a cell is written as `\|`, so the output parses back to the same table.
- `chunkTable(table, { maxTokens, countTokens })` returns `{ text, rowStart, rowEnd }[]`:
  - Each chunk's `text` is `toMarkdown(headers, rows.slice(rowStart, rowEnd))`, so every chunk has the header.
  - Fill greedily: add rows to the current chunk while `countTokens(text) <= maxTokens`, then start a new chunk. Chunks cover every row exactly once, in order.
  - `maxTokens` must be a positive integer, otherwise `RangeError`.
  - If the header alone is over the limit, throw a `RangeError` containing `"header"`. If a single row plus the header is over the limit, throw a `RangeError` containing `"row N"` (its 0-based index). Don't silently truncate.
  - A table with no rows gives `[]`.
- `countTokens` is injected, so you can use any tokenizer. The tests count words.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
