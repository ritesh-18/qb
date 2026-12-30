# 081 · Rule-Based Entity Extraction

**Topic:** information extraction · **Why it matters:** before (or instead of) asking an LLM, many pipelines pull out dates, amounts and emails with rules. Rules are fast, free, predictable and easy to test, and they're a good way to check or redact what an LLM sees.

Build an extractor for dates, money amounts (with Indian formats) and emails that returns exact character spans. Write your code in `src/index.ts`.

```bash
npm test -- 081
npm run test:solution -- 081
```

```ts
type EntityType = 'date' | 'amount' | 'email';
interface Money { currency: 'INR' | 'USD'; value: number }
interface Entity {
  type: EntityType;
  text: string;            // exactly text.slice(start, end)
  start: number;           // UTF-16 offsets (normal JS string indexes)
  end: number;
  normalized: string | Money; // L2
  confidence: number;         // L3
}
```

Fill in all fields from L1 onwards. L1 tests only check `type`, `text`, `start` and `end`.

---

## L1 · Find dates, amounts and emails

```ts
extractEntities('Invoice to priya@example.in on 2024-03-15 for ₹1,50,000.');
// email 'priya@example.in', date '2024-03-15', amount '₹1,50,000'
```

`extractEntities(text)` returns entities sorted by `start`. It must recognise:

- **Emails:** `local@domain.tld`, where the TLD is 2+ letters. A trailing `.` at the end of a sentence is not part of the email.
- **Dates:**
  - `YYYY-MM-DD`
  - `D/M/YYYY` with `/`, `-` or `.` between parts, 1 or 2 digits for day and month (`15/08/2024`, `5-1-2025`)
  - day + month name + year: `12 March 2024`, `1st Jan 2025`, with an optional comma before the year
  - month name + day + year: `March 12, 2024`
  - Month names: full or 3-letter (`Sep` and `Sept` both work), any case.
- **Amounts:**
  - a marker `₹`, `Rs`, `Rs.`, `INR`, `$` or `USD`, an optional space, then a number with optional commas **between digits** and optional decimals, then an optional unit: `lakh(s)`, `crore(s)`, `cr`, `k`, `million`, `mn`.
  - a bare number followed by `lakh(s)` or `crore(s)` (`2.5 crore`). A number with no marker and no unit is **not** an amount.
- Entities never overlap. When two matches overlap, keep the one that **starts first**; if they start together, the **longer** one; then the more confident one.
- `text.slice(start, end) === entity.text` must always hold, including after emoji (which use 2 UTF-16 units).

## L2 · Normalize dates and currency

- `normalizeDate(raw)` returns `YYYY-MM-DD`, or `null` for anything it can't parse or an impossible date (`31/02/2024`, `29/02/2023`, month 13). Leap years follow the Gregorian rule. **Slash, dash and dot dates are day first** (Indian and British convention): `05/03/2024` is 5 March.
- `parseAmount(raw)` returns `{ currency, value }` or `null`:
  - `$` and `USD` → `'USD'`; `₹`, `Rs`, `INR`, or no marker with lakh/crore → `'INR'`.
  - Remove commas (`1,50,000` is Indian grouping for 150000). Units: `k` = 1,000, `lakh` = 100,000, `million`/`mn` = 1,000,000, `crore`/`cr` = 10,000,000.
  - Round to 2 decimal places. A bare number (`'500'`) returns `null`.
- `extractEntities` sets `normalized`: the ISO string for dates, a `Money` for amounts, and the lowercased email for emails. **Date matches that don't normalize are not entities.**

## L3 · Confidence and spans for highlighting

- Each entity gets a `confidence`:

  | Pattern | Confidence |
  | --- | --- |
  | email | 0.99 |
  | `YYYY-MM-DD` | 0.95 |
  | `D/M/YYYY` with day > 12 (only one reading) | 0.9 |
  | `D/M/YYYY` with day ≤ 12 (could be US month-first) | 0.7 |
  | date with a month name | 0.9 |
  | amount with a currency marker | 0.95 |
  | amount with only lakh/crore | 0.75 |

- `extractEntities(text, { minConfidence })` drops entities below the threshold, **after** resolving overlaps. `minConfidence` outside `[0, 1]` throws `RangeError`.
- `highlight(text, entities, render?)` returns the text with each entity replaced by `render(entity)`. The default render is `[[type:text]]`. Entities may come in any order. Throw an `Error` containing `"overlap"` if two entities overlap, and one containing `"span"` if an entity's offsets are out of range or `text.slice(start, end)` doesn't equal `entity.text` (stale spans from another text).

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
