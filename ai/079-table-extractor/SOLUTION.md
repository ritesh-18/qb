# 079 · Table to Text for RAG: Solution and analysis

## Why interviewers ask this

- **Tables break naive RAG.** A fixed-size chunker splits a 200-row pricing table into pieces, and only the first piece has the header row. A chunk that says `| Team | 1,999 | 20 |` means nothing to the retriever or the model. Teams building RAG over financial reports, product catalogues and internal spreadsheets run into this early.
- **It tests parsing with real-world edge cases:** optional pipes, escaped pipes, alignment colons, ragged rows, empty and duplicate headers.
- **It tests chunking design under a token budget** with an injected tokenizer, which is the same skill as question 003 and 005, applied to structured data.

**What they expect from a 2-year AI engineer:** a parser that handles markdown table syntax correctly (L1), a serialization that makes each row self-explanatory (L2), and header-preserving chunking that respects a token limit and fails clearly when it can't (L3). Bonus points for discussing when to send tables to SQL instead of to a vector store.

## The key idea

**A cell only has meaning together with its column name.** So keep them together, at both granularities:

```
| Plan | Price (INR) | Users |          row-wise (L2):
|------|------------:|------:|          "Plan: Pro; Price (INR): 499; Users: 5"
| Free | 0           | 1     |
| Pro  | 499         | 5     |          chunk-wise (L3):
| ...200 more rows...        |          | Plan | Price (INR) | Users |   ← repeated
                                        | --- | --- | --- |
                                        | rows 0..39 |
                                        ---------------------------
                                        | Plan | Price (INR) | Users |   ← repeated
                                        | --- | --- | --- |
                                        | rows 40..79 |
```

Row-wise text is best for "lookup" questions (what does Pro cost?). Header-preserving chunks are best when the model needs to compare several rows (which plan has the most users under ₹1,000?).

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Parsing | Character scan for `\|` escapes. Separator row required. Pad short rows, reject long ones. |
| L2 | Row serialization | `Header: value` pairs, skip empty cells, unique headers, optional table name for context. |
| L3 | Chunking | Repeat the header in every chunk. Greedy fill by counted tokens. Throw rather than truncate. |

### Pad short rows, reject long rows
Markdown writers often leave trailing cells out, and padding with `''` matches how renderers such as GitHub display them. Extra cells are different: there's no header to attach them to, so the value would lose its meaning. A clear error is better than guessing.

### Why skip empty cells in serialization
`Users: ` with no value adds tokens and noise to the embedding. Leaving it out keeps the row text short and focused.

### Why a table name
"Capital: Bengaluru" from a table of state capitals and "Capital: ₹10 crore" from a funding table embed close together but mean different things. Prefixing the table's name or caption (often the nearest heading above it) separates them.

### Why throw on an oversized row
Silently cutting a row drops facts the user may ask about, and nobody notices until the answer is wrong. Throwing forces a decision: raise the limit for this table, or fall back to row-wise serialization for that row.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
export function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; }
    else if (ch === '|') { cells.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function chunkTable(table: Table, { maxTokens, countTokens }: ChunkOptions): TableChunk[] {
  // ...validate maxTokens and the header...
  const chunks: TableChunk[] = [];
  let start = 0;
  while (start < table.rows.length) {
    if (countTokens(toMarkdown(table.headers, [table.rows[start]!])) > maxTokens) {
      throw new RangeError(`row ${start} is too large for maxTokens`);
    }
    let end = start + 1;
    while (end < table.rows.length &&
           countTokens(toMarkdown(table.headers, table.rows.slice(start, end + 1))) <= maxTokens) end++;
    chunks.push({ text: toMarkdown(table.headers, table.rows.slice(start, end)), rowStart: start, rowEnd: end });
    start = end;
  }
  return chunks;
}
```

`split('|')` is the tempting one-liner for `splitRow`, but it breaks on `\|`, which is common in tables of code or regex examples.

## Complexity

- `splitRow`: O(line length). `parseMarkdownTable` and `extractTables`: O(input size).
- `serializeRows`: O(cells).
- `chunkTable`: as written, each candidate chunk is re-rendered and re-counted, so a chunk of k rows costs O(k²) row renders. Fine for tables of hundreds of rows. For big tables, count each row line once and add (token counts are close to additive across lines), then verify the final chunk once.

## Common mistakes

1. **`line.split('|')`**, which breaks escaped pipes and produces empty first and last cells.
2. **Treating any line with a pipe as a table.** Prose like "A | B testing" is not a table. Require the separator row.
3. **Keeping the header only in the first chunk.** Every later chunk becomes meaningless numbers.
4. **Counting tokens on rows alone** and forgetting the repeated header, so chunks go over the limit.
5. **Silently truncating oversized rows or cells.**
6. **Duplicate headers collapsing into one key** when building objects like `{ [header]: value }`, which drops a column.
7. **Embedding only the serialized rows and losing the table.** Store a link from each row back to its table (or chunk), so the model can see neighbouring rows when it needs to compare.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| splitRow variants | Optional pipes, escaped pipes, empty cells. |
| parse with padding | Alignment colons and ragged rows. |
| header-only table | Valid edge case. |
| separator and column validation | Not every piped line is a table. Extra cells fail loudly. |
| extractTables | Finds several tables, ignores prose with a pipe. |
| row serialization | `Header: value` format and empty-cell skipping. |
| table name prefix | Context for embeddings. |
| unique headers | Empty and duplicate column names. |
| toMarkdown round trip | Escaping is correct. |
| chunks repeat the header and fit | The core L3 guarantee, with an exact budget. |
| chunks cover every row once | No row lost or duplicated. |
| header or row too large | Clear failures with the row index. |

## How to test

```bash
cd practice/ai
npm test -- 079
npx vitest 079                  # watch mode
npx vitest run 079 -t "L2"      # one level
npm run test:solution -- 079
```

## Follow-up questions to expect

- **"Row-wise or chunk-wise: which do you index?"** Often both. Index the row sentences for precise lookups and keep the chunks (or the whole table) as the context you send to the model, a "small-to-big" retrieval pattern.
- **"When should tables skip the vector store entirely?"** When users ask aggregate questions: sums, averages, "how many", "top 5 by". Load the table into SQL or a dataframe and let the model write a query (text-to-SQL). Embeddings are bad at arithmetic.
- **"What about tables in PDFs and HTML?"** Extract them first: `<table>` elements in HTML, a table-detection tool for PDFs. Merged cells and multi-row headers need flattening, for example "Revenue / Q1".
- **"How do you handle a very wide table?"** Split by columns as well: keep the key column (like "Plan") in every column group, the same way we keep the header in every row group.
- **"How do you test retrieval over tables?"** Write questions whose answers are single cells and check that the right row is retrieved (recall@k, question 049), plus a few comparison questions that need several rows.
