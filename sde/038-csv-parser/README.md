# 038 · Robust CSV parser

**Topic:** state machines, parsing, streaming · **Asked at:** Stripe, Razorpay, Zoho, Freshworks, Salesforce, any team with a "bulk upload" feature

Parse CSV correctly: quotes, escaped quotes, newlines inside fields, other delimiters, and finally a streaming parser that gets the file in chunks and reports errors with line numbers. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 038                  # your code
npm run test:solution -- 038     # the reference solution
```

---

## L1 · Simple rows and headers

```ts
parse('a,b,c\n1,2,3');                       // [['a','b','c'], ['1','2','3']]
parseWithHeaders('name,city\nAsha,Pune\n');  // [{ name: 'Asha', city: 'Pune' }]
```

- `parse(text)` returns `string[][]`. Rows end at `\n`, `\r\n` or a lone `\r`. Fields are separated by `,`.
- Spaces are part of the field (no trimming). `,,` gives three empty fields.
- A trailing line break doesn't create an extra row. **Completely blank lines are skipped.** `parse('')` is `[]`.
- `parseWithHeaders(text)` uses the first row as headers and returns one object per remaining row.
  - A row with a different number of fields than the header throws a `CsvError` (already in the stub) whose message contains `expected N fields but found M`, with `line` set to the row's line number (1-based).
  - Duplicate header names throw a `CsvError` containing `duplicate header`.

## L2 · Quotes, escapes, newlines in fields, custom delimiter

- A field that **starts** with `"` is quoted. It ends at the next `"` that isn't doubled. Inside it, the delimiter and line breaks are ordinary characters, and `""` means one `"`.
  - `"Pune, MH"` → `Pune, MH`. `"He said ""hi"""` → `He said "hi"`. `""` → empty string.
  - A line break inside quotes is kept exactly as written (`\r\n` stays `\r\n`).
- After the closing quote, the next character must be the delimiter, a line break, or the end of input. Anything else is a `CsvError` containing `after closing quote`.
- A `"` inside an unquoted field (`ab"c`) is a `CsvError` containing `quote inside an unquoted field`.
- An unclosed quote at the end of the input is a `CsvError` containing `unterminated`.
- A line that is just `""` is a row with one empty field, not a blank line.
- `parse` and `parseWithHeaders` take `{ delimiter }` (default `,`). It must be exactly one character, and not `"`, `\n` or `\r`, or throw a `RangeError`.

## L3 · Streaming parser

```ts
const p = new CsvStreamParser({ onRow: (row, line) => save(row, line) });
p.write('id,name\n1,As');   // onRow(['id','name'], 1) is called now
p.write('ha\n');            // onRow(['1','Asha'], 2)
p.end();
```

- `new CsvStreamParser({ delimiter?, onRow })`. `write(chunk)` can be called any number of times. **A chunk can end anywhere**: in the middle of a field, inside quotes, right after a `"`, or between `\r` and `\n`. The rows must be exactly the same as `parse` on the whole text.
- Call `onRow(row, line)` as soon as a row is complete. `line` is the 1-based line where the row **starts**. Line breaks inside quoted fields and blank lines count as lines. `\r\n` counts as one line break, even when split across chunks.
- `end()` flushes the last row (if there's one without a trailing line break). Calling `end()` again does nothing. `write` after `end` throws an `Error` containing `after end`.
- Every `CsvError` has `line` and a message starting with `line N: `. For an unterminated quote, `line` is where the quote was **opened**.
- `parse` and `parseWithHeaders` should reuse this parser.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
