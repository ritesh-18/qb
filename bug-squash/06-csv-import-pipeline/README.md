# 06 · CSV import pipeline

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the product import job behind the "Upload catalog (CSV)" button in a seller dashboard. A file is parsed, each row is validated and turned into a `Product`, and valid products are written to the database in batches. Start with `src/importer.ts` (`importProducts`), which calls `src/csv.ts` (parsing), `src/validate.ts` (row validation) and `src/db.ts` (an in-memory stand-in for the products table, where `insertMany` is an upsert by id).

## Your job
1. Run `npm test -- 06`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 06` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #4471 (seller: Green Thumb Supplies)**
> "Every file I export from Excel on my Windows laptop is rejected with `missing required columns: category`. The column is right there, I can see it. If my colleague re-saves the file on her Mac, it uploads fine."

> **Ticket #4502 (seller: PackRight)**
> "We sell `BOX 10` (a single small box) and `BOX10` (a pack of ten). After this morning's upload the catalog only has one of them, and it has the wrong name and price. The upload report said 0 errors."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 06               # visible tests against src/
npx vitest 06                # watch mode while you work
npm run check -- 06          # visible tests + hidden-style checks against src/
npm run test:solution -- 06  # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/06-csv-import-pipeline/SOLUTION.md). It contains spoilers.
