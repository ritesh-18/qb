# 038 · Robust CSV parser: Solution and analysis

## Why interviewers ask this

- **"Just split on commas" is the trap.** Almost everyone starts with `text.split('\n').map(l => l.split(','))`. It breaks on the first address field (`"Pune, MH"`), the first quote in a product name, and the first multi-line comment. The interview checks whether you know that, and whether you reach for a **state machine**.
- **Bulk upload is a real feature in most B2B products**: importing contacts, products, bank statements, payouts, inventory. Files are large, come from Excel with `\r\n` line endings, and users need "row 4,812 has a problem", not "invalid file".
- **Streaming is the SDE-2 part.** A 2 GB file must not be read into memory. Parsing chunk by chunk, where a chunk can end in the middle of anything, tests whether your state really lives in the object and not in local variables.

**At SDE-2 level, they expect you to:** write a clean character-level state machine, explain each state, handle chunk boundaries without special cases, and produce useful errors. Knowing RFC 4180 by name is a plus.

## The key idea

Read one character at a time and keep a small **state**:

```
                    "                       "
   ┌─────────────┐ ───►  ┌─────────┐  ───►  ┌───────────────┐
   │ FieldStart  │       │ Quoted  │  ◄───  │ QuoteInQuoted │
   └─────────────┘       └─────────┘   "    └───────────────┘
      │ other char         (anything else       │ delimiter → end field
      ▼                     is field text)      │ newline   → end row
   ┌─────────────┐                              │ other     → error
   │  Unquoted   │  delimiter → end field
   └─────────────┘  newline   → end row
                    "         → error
```

The trick is `QuoteInQuoted`: when you see `"` inside a quoted field, you can't know yet whether it closes the field or is the first half of `""`. You wait for the next character. If it's another `"`, add one quote and go back to `Quoted`. Otherwise the field is closed.

Because every decision depends only on the current state and the current character, the parser can stop after **any** character and continue later. That's what makes streaming work with no special code for chunk boundaries.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Rows, fields, headers | Even without quotes, use the state machine from the start. Blank lines skipped. Header length check with line numbers. |
| L2 | Quotes, `""`, newlines in quotes, delimiter | The `QuoteInQuoted` state. Strict errors for malformed quoting. Delimiter validated up front. |
| L3 | Chunks, `onRow`, line numbers | All state in fields of the class. `skipLF` flag for `\r\n` across chunks. Track `rowLine` and `quoteLine` for errors. `parse` is just "one big chunk". |

### Handling `\r\n` across chunks

When you see `\r`, treat it as a line break immediately and set `skipLF = true`. If the next character (maybe in the next chunk) is `\n`, ignore it as a line break. This handles `\r\n`, `\n` and old-Mac `\r` the same way, and never needs to look ahead.

Inside quotes, the characters are kept as written, so the `\n` after `\r` is still added to the field. It just doesn't count as a second line.

### Strict or lenient?

Real files are messy. This solution is strict about quotes (errors on `ab"c` and `"abc"def`), which is safest for financial data: you'd rather reject a file than silently import a wrong amount. Many libraries offer a lenient mode that treats stray quotes as text. Say which you'd choose and why.

### Which line number?

Users open the file in a text editor or Excel and go to a line, so report the **physical line** where the row starts. A row with a multi-line quoted field covers several lines, which is why the row's line and the current line are tracked separately. For an unterminated quote, the useful line is where the quote **opened**: the end of the file tells the user nothing.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private consume(c: string): void {
  if (this.skipLF) {
    this.skipLF = false;
    if (c === '\n') { if (this.state === State.Quoted) this.field += c; return; }
  }
  const newline = c === '\n' || c === '\r';
  switch (this.state) {
    case State.Quoted:
      if (c === '"') this.state = State.QuoteInQuoted;
      else { this.field += c; if (newline) this.newLine(c); }
      return;
    case State.QuoteInQuoted:
      if (c === '"') { this.field += '"'; this.state = State.Quoted; return; }
      if (c === this.delimiter) return this.endField();
      if (newline) return this.lineBreak(c);
      throw new CsvError(`unexpected character ${JSON.stringify(c)} after closing quote`, this.line);
    case State.FieldStart:
      if (c === '"') { this.state = State.Quoted; this.rowHasQuotedField = true; this.quoteLine = this.line; return; }
    // falls through
    case State.Unquoted:
      if (c === this.delimiter) return this.endField();
      if (newline) return this.lineBreak(c);
      if (c === '"') throw new CsvError('quote inside an unquoted field', this.line);
      this.field += c;
      this.state = State.Unquoted;
  }
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `write(chunk)` | O(chunk length) | O(current row) |
| `parse(text)` | O(n) | O(output) |
| Streaming a file | O(n) total | O(longest row), independent of file size |

String concatenation with `+=` is fast in V8 (it builds ropes). For very large fields, collecting characters in an array and joining once is the alternative.

## Common mistakes

1. **`split('\n')` then `split(',')`.** Breaks on commas and newlines inside quotes.
2. **Splitting chunks on `\n` before parsing** in the streaming version. The `\n` may be inside a quoted field.
3. **Local variables for state** in `write`, so the state resets at every chunk boundary.
4. **Treating `\r\n` split across two chunks as two line breaks**, which creates an empty row or shifts every line number by one.
5. **Losing the last row** when the file doesn't end with a line break, because `end()` doesn't flush.
6. **Trimming fields.** `" 42"` and `"42"` might matter, and trimming inside quotes is definitely wrong.
7. **Reporting the line where the error was noticed** instead of where the problem started (the open quote).
8. **Skipping a row of `""`** because it "looks blank".

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| basic split | L1 behaviour. |
| `\r\n`, trailing newline, empty fields, blank lines | Line ending and blank-line rules. |
| spaces kept | Mistake 6. |
| headers, wrong field count, duplicate header | Errors carry the right line. |
| delimiter inside quotes, `""` escape | The core of quoting. |
| newlines inside quotes | Mistake 1, and `\r\n` kept as written. |
| custom delimiter and bad ones | `;` and tab files, `RangeError`. |
| malformed quoting | Strict mode errors. |
| `""` row is not blank | Mistake 8. |
| every chunk size 1 to 7 gives the same rows | Chunk boundaries anywhere (mistakes 2 and 3). |
| rows emitted as soon as complete | Real streaming, not buffering. |
| line numbers with multi-line fields and blank lines | Physical line of row start. |
| `\r` and `\n` in different chunks | Mistake 4. |
| errors carry lines, open-quote line | Mistake 7. |
| `end()` twice, write after end | Lifecycle rules (mistake 5). |

## How to test

```bash
cd practice/sde
npm test -- 038
npx vitest 038                  # watch mode
npx vitest run 038 -t "L2"      # one level
npm run test:solution -- 038
```

## Follow-up questions to expect

- **"Plug it into a Node stream."** Wrap it in a `Transform` stream: `transform(chunk)` calls `write(decoder.write(chunk))` and pushes rows, `flush` calls `end()`. Use `StringDecoder` (or `TextDecoder` with `stream: true`) so a UTF-8 character split across two byte chunks isn't corrupted. Respect backpressure by not pushing faster than the consumer reads.
- **"Upload of 5 million rows to the database."** Stream rows, validate each (see question 037), insert in batches of 1,000 inside transactions, and write bad rows to an error file with their line numbers. Run it as a background job with progress, not inside the HTTP request.
- **"What about Excel's quirks?"** A UTF-8 BOM at the start (strip `\uFEFF`), semicolons as the delimiter in European locales (auto-detect from the first line), and numbers like `1,234.50`. Also protect against **CSV injection** when *exporting*: a cell starting with `=`, `+`, `-` or `@` can run as a formula in Excel, so prefix it with `'`.
- **"Make it faster."** Scan with `indexOf` for the next special character instead of looking at every character, and slice substrings instead of concatenating. Libraries like Papa Parse do this. In very hot paths, parse bytes rather than strings.
- **"How do you test a parser like this?"** Property-based testing: generate random rows (with quotes, delimiters and newlines), write them as CSV with a known-correct writer, parse them back in random chunk sizes, and check you get the original rows.
