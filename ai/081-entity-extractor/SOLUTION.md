# 081 · Rule-Based Entity Extraction: Solution and analysis

## Why interviewers ask this

- **Not everything needs an LLM.** Dates, amounts, emails, phone numbers, PAN and GSTIN numbers follow patterns. Rules extract them in microseconds, cost nothing, and never hallucinate. Many production pipelines use rules first, and an LLM only for what rules can't handle. Libraries like spaCy (with its `EntityRuler`), Microsoft Recognizers-Text and Duckling are built on this idea.
- **Rules are also guardrails around LLMs.** Check that an amount in the model's answer really appears in the source, redact emails before sending text to a third-party API, or highlight extracted fields so a human can verify them.
- **It's full of real edge cases:** Indian number grouping (`1,50,000`), lakh and crore, day-first versus month-first dates, impossible dates, overlapping matches, and offsets that break with emoji.

**What they expect from a 2-year AI engineer:** careful regular expressions with exact spans (L1), correct normalization including validation and Indian conventions (L2), and a confidence model plus span handling a UI can trust (L3). Also an honest view of where rules stop working and when to use a model instead.

## The key idea

Run several **rules**, each a pattern plus a function that validates and normalises the match. Then resolve overlaps.

```
"loan of ₹3 lakh on 05/03/2024"
rules:  amount(marker)   ₹3 lakh       [8, 15)  0.95
        amount(unit)       3 lakh      [9, 15)  0.75   ← overlaps, starts later: dropped
        date(D/M/Y)               05/03/2024  [19, 29)  0.7 → "2024-03-05"
```

A match that doesn't validate (`31/02/2024`) produces no entity. Confidence reflects **ambiguity of the pattern**: `25/03/2024` can only be day-first, `05/03/2024` could be read either way by a US-formatted source.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Patterns and spans | One global regex per format. Offsets from `match.index`. Greedy overlap resolution sorted by (start, -length, -confidence). |
| L2 | Normalization | Day-first dates with real calendar validation. Money as `{ currency, value }`, commas removed, units multiplied, rounded to paise/cents. |
| L3 | Confidence and highlighting | Confidence per rule, threshold after overlap resolution. Highlight builds a new string left to right and verifies every span. |

### Why validate inside the rule
If `31/02/2024` became an entity with `normalized: null`, every consumer would need a null check, and a highlight UI would mark something that isn't a date. Rejecting it at extraction keeps the contract simple: every entity is valid.

### Why commas only between digits
A pattern like `\d[\d,]*` happily matches `500,` in "₹500, thanks", so the entity text includes a comma. `\d+(?:,\d+)*` allows `1,50,000` and `2,500` but never a trailing comma. Note it doesn't enforce Indian or Western grouping rules. Both appear in real Indian text, so being lenient here is deliberate.

### Why filter by confidence after resolving overlaps
The threshold should only **remove** entities. It should never change **which text** an entity covers. If you filter first, removing a long, low-confidence match can let a shorter match inside the same region take its place, so raising the threshold changes spans as well as counts. Resolving overlaps first means every threshold gives a subset of the same list, which is easier to reason about and to test.

### Why UTF-16 offsets
JavaScript strings index by UTF-16 code units. `match.index` and `slice` use the same units, so they agree. Problems start when offsets are sent to a system that counts code points (Python) or bytes (many tokenizers). Document the unit in the API, as the `Entity` type does.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The key parts:

```ts
function isoDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
  return d > days ? null : `${y}-${pad(m)}-${pad(d)}`;
}

{
  type: 'date',
  re: /\b(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}\b/g,
  build: (m) => {
    const iso = normalizeDate(m[0]);
    if (!iso) return null;
    return { normalized: iso, confidence: +m[1]! > 12 ? 0.9 : 0.7 };
  },
},

// overlap resolution
candidates.sort((a, b) => a.start - b.start || b.end - a.end || b.confidence - a.confidence);
let lastEnd = -1;
for (const c of candidates) {
  if (c.start < lastEnd) continue;
  kept.push(c);
  lastEnd = c.end;
}
```

`highlight` builds the result from left to right with a cursor, instead of inserting into the string (which shifts every later offset):

```ts
for (const e of sorted) {
  if (/* out of range or */ text.slice(e.start, e.end) !== e.text) throw new Error(`bad span ...`);
  if (e.start < pos) throw new Error('entities overlap');
  out += text.slice(pos, e.start) + render(e);
  pos = e.end;
}
return out + text.slice(pos);
```

## Complexity

- `extractEntities`: O(R × n) for R rules over n characters (each regex is linear for these patterns), plus O(k log k) to sort k candidates.
- `normalizeDate`, `parseAmount`: O(length of the match).
- `highlight`: O(n + k log k).

## Common mistakes

1. **Month-first parsing for Indian text.** `05/03/2024` becomes 3 May instead of 5 March, and nobody notices until a payment date is wrong.
2. **Not validating dates.** `31/02/2024` turns into 2 March through JavaScript's `Date` overflow (`new Date(2024, 1, 31)`).
3. **`parseFloat('1,50,000')`**, which returns 1. Remove commas first.
4. **Floating-point surprises** like `2.3 * 1e5 = 229999.99999999997`. Round to 2 decimals.
5. **Treating every number as money.** Order ids and quantities become "amounts".
6. **Forgetting to reset `lastIndex`** on a global regex that's reused across calls, so the second call starts in the middle of the text.
7. **Inserting markup into the string in place,** which shifts the offsets of every later entity.
8. **Assuming offsets are characters.** Emoji and some Indic characters take 2 UTF-16 units, so "character 5" means different things in different languages.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| each type with exact spans | `slice(start, end) === text`. |
| date formats | All five shapes, ordinal suffixes, comma before the year. |
| rupee and dollar forms | Markers, Indian grouping, units, bare lakh/crore. |
| bare numbers, trailing punctuation | No false positives, no swallowed commas or periods. |
| emoji offsets | UTF-16 indexes stay consistent. |
| normalizeDate | Day-first, dots, month names, `Sept`. |
| impossible dates and leap years | Real calendar validation. |
| parseAmount | Indian grouping, units, decimals, currency choice. |
| invalid dates skipped, normalized filled | L2 behaviour inside `extractEntities`. |
| confidence table | Ambiguity is scored as specified. |
| minConfidence | Filtering and validation. |
| overlap resolution | The earlier, longer, more specific match wins. |
| highlight | Correct output after emoji, custom render. |
| overlap and stale spans | Highlight refuses inconsistent input. |

## How to test

```bash
cd practice/ai
npm test -- 081
npx vitest 081                  # watch mode
npx vitest run 081 -t "L2"      # one level
npm run test:solution -- 081
```

## Follow-up questions to expect

- **"When would you use an LLM instead?"** For entities without a fixed shape (people, organisations, product names), for relative dates ("next Friday", "end of the quarter", which also need a reference date), and for context ("the amount *due*", not every amount). A common hybrid: rules for the shaped fields, an LLM with structured output for the rest, and rules again to verify the LLM's values appear in the source.
- **"How do you resolve the ambiguous `05/03/2024`?"** Use context: the document's locale, other dates in the same document (if any has day > 12, the convention is known), or the source system's format. Keep the low confidence and send uncertain cases to review.
- **"How would you measure this extractor?"** A labelled set of real texts with expected spans. Report precision and recall per entity type (question 047 has F1), and track exact-span versus overlapping-span matches separately.
- **"How do you add PII redaction?"** The same machinery with more rules (phone numbers, Aadhaar, PAN, card numbers with a Luhn check), then `highlight` with a render function that returns `[EMAIL]` instead of the text.
- **"Will these regexes be slow on huge inputs?"** These patterns are linear. Watch for nested quantifiers like `(\d+,?)+`, which can backtrack exponentially (ReDoS) on crafted input. Test with long adversarial strings or use a linear-time engine such as RE2.
