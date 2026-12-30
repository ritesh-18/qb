# 067 · PII redaction

**Topic:** privacy and safety · **Why it matters:** before you send a support ticket, chat log or document to an LLM provider or a vector database, personal data (PII: personally identifiable information) such as emails, phone numbers, PAN and card numbers usually has to be removed, and often put back in the final answer.

Build a regex-based PII detector, redactor and a reversible "vault" that swaps PII for placeholders before the LLM call and restores it afterwards. Write your code in `src/index.ts`.

```bash
npm test -- 067
npm run test:solution -- 067
```

---

## L1 · Redact emails and phones

```ts
redact('Mail asha@ex.com or call +91 98765 43210');
// { text: 'Mail [EMAIL] or call [PHONE]',
//   found: [{ type: 'EMAIL', value: 'asha@ex.com', start: 5, end: 16 }, { type: 'PHONE', ... }] }
```

- `detect(text, types?): PiiMatch[]` finds PII and returns `{ type, value, start, end }` (positions in the original text, `end` exclusive), sorted by `start`.
- `redact(text, { types? })` returns `{ text, found }`, where every match is replaced by `[TYPE]`, and `found` is the result of `detect`.
- **EMAIL:** local part of letters, digits and `._%+-`; `@`; domain labels of letters, digits and `-` separated by dots; a final label of 2 or more letters.
- **PHONE (Indian mobile):** an optional `+91` (optionally followed by a space or `-`) or `0` prefix, then 10 digits starting with 6, 7, 8 or 9. One space or `-` is allowed after the fifth digit (`98765 43210`). It must not touch other digits on either side, or a `+` before it.
- Everything else (order numbers, dates, pincodes) is left alone.

## L2 · PAN, Aadhaar-like numbers, and cards with Luhn

- `luhnValid(input: string): boolean` removes spaces and hyphens, then returns `true` if what's left is at least 2 digits and passes the **Luhn** checksum. Anything with other characters, or empty, is `false`.
- **CARD:** 13 to 19 digits, with at most one space or `-` between digits. Redact it **only if** `luhnValid` is true.
- **AADHAAR:** 12 digits, the first one 2 to 9, as three groups of 4 with the **same** separator between groups (a space, a `-`, or nothing). Real Aadhaar numbers also have a Verhoeff check digit. We don't check it, so this is "Aadhaar-like".
- **PAN:** 5 uppercase letters, 4 digits, 1 uppercase letter, as a whole word (`ABCPE1234F`).
- **Digit-run rule:** CARD and AADHAAR matches must not continue into more digits, even across a single space or `-`. So `2345 6789 0123 4567` is not an Aadhaar.
- **Overlaps:** check types in priority order **EMAIL, CARD, AADHAAR, PAN, PHONE**. A later match that overlaps an accepted one is dropped. A Luhn-failing card isn't accepted, so it blocks nothing.
- `types` limits detection to the listed types (default: all).

## L3 · Reversible tokenisation for LLM calls

```ts
const vault = new PiiVault();
const masked = vault.tokenize('Email asha@ex.com, phone 9876543210');
// 'Email <EMAIL_1>, phone <PHONE_1>'
const reply = await llm(masked);         // 'I have emailed <EMAIL_1>.'
vault.restore(reply);                    // 'I have emailed asha@ex.com.'
```

- `tokenize(text, { types? }): string` replaces each match with `<TYPE_n>`, where `n` counts from 1 **per type** for this vault.
- **Same value, same token**, across calls. Two values are the same if they match after normalising: EMAIL lowercased; PHONE digits only, last 10 digits (so `+91 98765 43210` equals `9876543210`); CARD and AADHAAR digits only; PAN as is.
- `restore(text): string` replaces every known `<TYPE_n>` with the **first spelling seen** for that value. Unknown or broken tokens are left as they are. Tokens may appear in any order and any number of times. `<EMAIL_1>` must never match part of `<EMAIL_10>`.
- `mappings()` returns `{ token, type, value }` in the order tokens were created. `size` is the number of tokens. `clear()` forgets everything and restarts numbering.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
