# 06 · CSV import pipeline: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Can you go from a failing assertion to the line that causes it, without guessing?
- **Reading unfamiliar code fast.** The pipeline is four small files. You need a map of it (parse → validate → batch → insert) within five minutes.
- **Using AI critically.** Two of these bugs have an "obvious" fix that an assistant will happily write and that is wrong. Spotting that is the point.
- **Explaining fixes.** For each change you should be able to say what was wrong, why, and how you know the fix is complete.

Interviewers score: how many bugs you fixed, how small and correct the fixes are, whether you wrote a test before fixing each ticket, and how you used the AI (did you check its answers, or paste them in?).

## Suggested approach for the 45 minutes

1. **Minutes 0 to 5.** Run `npm test -- 06`. Read the five failure messages. Don't fix anything yet.
2. **Minutes 5 to 10.** Map the code. `importer.ts` is the entry point. Note where line numbers come from (`csv.ts`), where ids are normalised (`validate.ts`) and where batches are flushed (`importer.ts`).
3. **Minutes 10 to 30.** Fix the failing tests, one bug at a time. Run the whole suite after each fix. One commit per bug.
4. **Minutes 30 to 45.** Tickets. For each one, write a failing test that reproduces it exactly as the customer describes, then fix it.
5. **Last 5 minutes.** `npm run check -- 06`, then write your one-line notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | importer.ts | Last partial batch never written |
| 2 | L1 | csv.ts | Error row numbers off by one |
| 3 | L2 | csv.ts | Comma inside quotes splits the field |
| 4 | L2 | csv.ts | Byte order mark breaks the first header |
| 5 | L3 | csv.ts | Windows line endings (CRLF) |
| 6 | L3 | validate.ts | Id normalisation removes inner spaces |

### Bug 1 (L1): Last partial batch never written

- **Symptom:** "imports every valid row of a small file" reports `inserted: 0`. With 5 rows and `batchSize: 2` only 4 are written (`batchSizes` is `[2, 2]`).
- **Where:** `src/importer.ts`, `importProducts`, after the loop.
- **Root cause:** the loop only writes a batch when it is full. Whatever is left in `batch` at the end of the file is never written. With the default batch size of 500, any file with fewer than 500 valid rows writes nothing at all.
- **Fix:**
  ```diff
     }
   
  +  if (batch.length > 0) {
  +    inserted += await db.insertMany(batch);
  +  }
  +
     return { totalRows: rows.length, inserted, errors };
  ```
- **How to find it:** the test says "expected 3, got 0" for `inserted`. Search for the only place `inserted` is increased. Ask yourself "what happens to the last batch?" Any time you see "do X when the buffer is full", check the end-of-input case.
- **Good prompt for the AI:** "In `importProducts`, trace what happens to `batch` for a file with 5 valid rows and batchSize 2. Which rows reach `db.insertMany`?"
- **Where AI goes wrong:** an assistant may suggest lowering the default `batchSize` or changing the condition to `batch.length >= 1`. The first hides the bug for small files. The second writes one row per batch, which destroys the point of batching.

### Bug 2 (L1): Error row numbers off by one

- **Symptom:** the report says rows `[2, 3]` are invalid, but in the file they are on lines 3 and 4. Sellers open the file, look at line 2, and see a perfectly good row.
- **Where:** `src/csv.ts`, `parseCsv`.
- **Root cause:** `i` is a 0-based array index. Line numbers are 1-based. `lineNumber = i` is one too small.
- **Fix:**
  ```diff
  -    const lineNumber = i;
  +    const lineNumber = i + 1;
  ```
- **How to find it:** follow `row` in the error back to where it is set: `row.line` in `importer.ts`, which comes from `parseCsv`. Check the base of every counter (0 or 1).
- **Good prompt for the AI:** "The importer reports errors with `row.line`. Where is `line` computed in `csv.ts`, and is it 0-based or 1-based? Blank lines are skipped, so the fix must keep counting physical lines."
- **Where AI goes wrong (the trap in this question):** paste only the failing test and the assistant usually proposes changing `importer.ts` to use the loop index, for example `errors.push({ row: index + 2, ... })` ("+1 for 1-based, +1 for the header"). That passes the visible test but is wrong: blank lines are skipped by the parser, so after a blank line every row number is wrong again. The check "reports file line numbers even when the file has blank lines" catches it. The real fix is one character in the parser, where the physical line number is known.

### Bug 3 (L2): Comma inside quotes splits the field

- **Symptom:** a row with `"Desk lamp, brass"` is rejected with `expected 5 columns, got 6`. The error appears in the importer, but the importer is fine.
- **Where:** `src/csv.ts`, `parseLine`.
- **Root cause:** the parser tracks `inQuotes`, but the comma branch ignores it. Every comma ends a field, even inside quotes.
- **Fix:**
  ```diff
  -    if (ch === ',') {
  +    if (ch === ',' && !inQuotes) {
  ```
- **How to find it:** write a minimal reproduction: `parseLine('a,"b, c",d', 1)`. You'll get 4 fields instead of 3 in one line of output. Moving from the end-to-end symptom to a one-line reproduction is the key skill.
- **Good prompt for the AI:** "Here is `parseLine`. What does it return for `a,\"b, c\",d`? Walk through the loop state (`inQuotes`, `current`) character by character."
- **Where AI goes wrong:** assistants often suggest "use a regex to split on commas not inside quotes" or "replace this with the `csv-parse` package". Both are rewrites. In a real codebase, adding a library might be the right long-term call, but in this round it's not the smallest fix, and the regex versions usually break on escaped quotes (`""`).

### Bug 4 (L2): Byte order mark breaks the first header

- **Symptom:** a file saved by Excel as "CSV UTF-8" is rejected with `missing required columns: id`, even though `id` is the first column.
- **Where:** `src/csv.ts`, `parseCsv`.
- **Root cause:** "CSV UTF-8" files start with a byte order mark (BOM), the invisible character `\uFEFF`. It ends up glued to the first header, so the header is `"\uFEFFid"`, not `"id"`. You can't see it in the error message or in most editors.
- **Fix:**
  ```diff
  +const BOM = '\uFEFF';
  +
   ...
  -  const lines = text.split('\n');
  +  const content = text.startsWith(BOM) ? text.slice(1) : text;
  +  const lines = content.split(/\r?\n/);
  ```
  (The `split` change is Bug 5. You can fix both in one place, but commit them separately.)
- **How to find it:** when a string "obviously" matches but the comparison fails, print it with `JSON.stringify` or print its char codes: `[...header[0]].map(c => c.charCodeAt(0))` shows `65279` (0xFEFF) at the front.
- **Good prompt for the AI:** "The header looks like `id` but `header.includes('id')` is false for a file saved by Excel as CSV UTF-8. What invisible characters could be at the start of the file, and where should they be removed?"
- **Where AI goes wrong:** a common suggestion is to make the column check fuzzy (`header.some(h => h.includes('id'))`) or to special-case `record['\uFEFFid']` in `validate.ts`. Both patch the symptom in the wrong layer. The BOM is a property of the file encoding, so strip it once, at the start of parsing.

### Bug 5 (L3): Windows line endings (CRLF)

- **Ticket:** #4471, "missing required columns: category" for files from Excel on Windows.
- **Where:** `src/csv.ts`, `parseCsv`.
- **Root cause:** Windows ends lines with `\r\n`. Splitting on `'\n'` leaves `\r` at the end of every line, so the last header is `"category\r"`. In data rows the last value also gets a trailing `\r`, so even if the header passed, every product's category would be `"garden\r"` and wouldn't match the "garden" filter.
- **Fix:**
  ```diff
  -  const lines = text.split('\n');
  +  const lines = content.split(/\r?\n/);
  ```
- **How to find it:** the ticket gives two clues: the *last* column, and *Windows* only. Last column plus Windows almost always means `\r`. Reproduce with `['id,...,category', 'a,...,garden'].join('\r\n')`.
- **Good prompt for the AI:** "Files from Windows fail but the same file re-saved on a Mac works, and the error names the last column. What differs between the two files, and where should `parseCsv` handle it?"
- **Where AI goes wrong:** adding `.trim()` in `validate.ts` or on the header only. Trimming the header fixes the error message, but the `\r` still ends up in the stored category, so the bug moves from "rejected" to "silently wrong data", which is worse.

### Bug 6 (L3): Id normalisation removes inner spaces

- **Ticket:** #4502, `BOX 10` and `BOX10` merged into one product.
- **Where:** `src/validate.ts`, `normalizeId`.
- **Root cause:** `raw.replace(/\s+/g, '')` removes *all* whitespace, not just the ends. `"BOX 10"` becomes `"BOX10"`. `insertMany` is an upsert by id, so the second row overwrites the first. No error is raised, so the report says 0 errors.
- **Fix:**
  ```diff
  -  return raw.replace(/\s+/g, '');
  +  return raw.trim();
  ```
- **How to find it:** "one product overwrote another" plus "upsert by id" means two rows produced the same id. Print the id the validator produces for each row.
- **Good prompt for the AI:** "`normalizeId` is used as the primary key. For which pairs of distinct input ids does it return the same value? Which of those collisions are acceptable?"
- **Where AI goes wrong:** an assistant may suggest making the database reject duplicates, or adding a uniqueness check in the importer. That turns silent data loss into an error, which is better than nothing, but the two ids really are different products. The real fix is to stop changing ids beyond trimming the ends.

## Regression tests to write

```ts
it('imports a file with Windows (CRLF) line endings', async () => {
  const db = new InMemoryProductDb();
  const text = ['id,name,price,stock,category', 'SKU-1,Rake,12.00,3,garden'].join('\r\n') + '\r\n';
  const report = await importProducts(text, db, { batchSize: 1 });
  expect(report.errors).toEqual([]);
  expect(db.get('SKU-1')?.category).toBe('garden'); // no trailing \r
});

it('keeps ids that differ only by inner spaces apart', async () => {
  const db = new InMemoryProductDb();
  const text = 'id,name,price,stock,category\nBOX 10,Small box,1.00,5,storage\nBOX10,Box of ten,9.00,2,storage';
  await importProducts(text, db, { batchSize: 2 });
  expect(db.count()).toBe(2);
});

it('reports file line numbers when the file has blank lines', async () => {
  const db = new InMemoryProductDb();
  const text = 'id,name,price,stock,category\nSKU-1,Mug,4.50,10,kitchen\n\nSKU-2,Cup,free,4,kitchen';
  const report = await importProducts(text, db, { batchSize: 1 });
  expect(report.errors.map((e) => e.row)).toEqual([4]);
});
```

## Using AI well in this round

1. **Give it the failing test and the code path,** not just the test. For Bug 2, include `csv.ts` as well as `importer.ts`, or it will fix the wrong file.
2. **Ask it to explain before it fixes.** "Why does this produce 6 columns?" gets you a real diagnosis. "Fix this test" gets you a patch.
3. **Ask for the smallest change.** Say "one or two lines, no new dependencies". Otherwise you get a new CSV parser.
4. **Check that it didn't touch the tests.** Assistants sometimes "fix" an expectation such as `[3, 4]` to `[2, 3]`.
5. **Give it the edge cases you know.** Blank lines, `\r\n`, BOM, `""`. These are where CSV code breaks, and the assistant won't test them unless asked.
6. **Run the full suite after every fix.** Bugs 4 and 5 live in the same lines. A fix for one can hide or reveal the other.
7. **Keep a fix log.** One line per bug, written as you go. It becomes your final summary.

## How to test

```bash
npm test -- 06               # visible tests against src/
npm run check -- 06          # visible tests + checks against src/
npm run test:solution -- 06  # visible tests against solution/
npm run check:solution -- 06 # everything against solution/
```

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Keep a folder of real-world fixture files (Excel on Windows, Excel on Mac, Google Sheets export, Numbers export) and run every import test against all of them. Most CSV bugs are "a file we never tried".
- **Would you use a CSV library?** Yes, in production. A mature parser handles quotes, CRLF, BOM and multi-line fields. The code that stays yours is validation, batching and error reporting, and those had bugs here too.
- **The upload said "0 errors" but lost data (Bug 6). How do you catch that?** Compare counts: rows read, rows valid, rows written, distinct ids. If `distinct ids < valid rows`, warn about duplicates in the report.
- **What if the database fails halfway through?** Some batches are written and some are not. Either wrap the whole import in one transaction (fine for thousands of rows), or make the import idempotent (it already upserts by id) and let the seller re-upload safely.
- **How would this scale to a 2 GB file?** Stream it: read line by line, validate, flush batches as you go, and never hold the whole file in memory. The batching logic here already works that way; `parseCsv` would need to become a streaming parser.
