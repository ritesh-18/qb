# 067 · PII redaction: Solution and analysis

## Why interviewers ask this

- **Every enterprise LLM project hits it.** Banks, insurers, hospitals and HR tools want to use LLMs on tickets and documents full of personal data. Laws such as India's Digital Personal Data Protection Act 2023 and the EU's GDPR, plus most security reviews, push you to minimise what leaves your systems. A redaction step before the LLM call, and before writing to logs and vector stores, is a standard answer.
- **The L3 pattern is what makes it usable.** Pure redaction breaks tasks: "reply to the customer at [EMAIL]" is useless. Swapping values for stable placeholders, then restoring them in the answer, keeps the task working while the provider never sees the real data. Tools such as Microsoft Presidio offer this kind of reversible anonymisation.
- **It tests regex skill and careful edge cases.** Boundaries, overlapping patterns, checksums, and not corrupting the text you hand back.

**What's expected from a 2-year AI engineer:** solid email and phone patterns with boundaries (L1), Indian-specific IDs and a checksum to cut false positives (L2), and a vault with consistent tokens and safe restoring (L3). Then a clear statement of the limits of regexes (names and addresses need an NER model, a model that tags named entities like people and places) and where the vault lives (server side, scoped per request or conversation).

## The key idea

### 1. Find, resolve overlaps, then replace from the original
Collect matches by type in a fixed priority order, drop overlaps, sort by position, then build the output in one pass from the original text:

```
"pay 9876543210@pay.example.com"
EMAIL  → [4, 30)  accepted
PHONE  → [4, 14)  overlaps EMAIL → dropped
result → "pay [EMAIL]"
```

Replacing in place while scanning shifts every later index. Building a new string from slices avoids that.

### 2. Checksums turn "looks like" into "probably is"
Any 16-digit number looks like a card. Luhn rejects about 9 in 10 random digit strings, so order numbers and reference IDs stop getting redacted. Luhn from the right: double every second digit, subtract 9 if above 9, and the total must end in 0.

### 3. Lookarounds for digit boundaries
`\b` doesn't help between digits and spaces. We use `(?<!\d[ -]?)` before and `(?![ -]?\d)` after, so a 12-digit Aadhaar-like match can't be the first part of a 16-digit number.

### 4. Vault: stable placeholders, one-pass restore
```
tokenize: "asha@ex.com ... ASHA@EX.COM ... 9876543210"
           <EMAIL_1>   ...  <EMAIL_1>   ...  <PHONE_1>
restore:  regex /<(EMAIL|PHONE|PAN|AADHAAR|CARD)_(\d+)>/g → lookup
```

Stable tokens let the LLM reason ("these two messages are from the same person") without knowing who. The restore regex matches whole tokens with the closing `>`, so `<EMAIL_1>` can't eat the start of `<EMAIL_10>`, and a single `replace` pass never re-scans restored values.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Emails, phones | Regex with lookarounds; report positions; rebuild text from slices. |
| L2 | PAN, Aadhaar-like, cards | Luhn for cards; same-separator backreference for Aadhaar; priority order for overlaps. |
| L3 | Reversible vault | Per-type counters; normalised keys so spellings match; first spelling restored; single-pass restore. |

**Why priority order?** Emails can contain digits that look like phones, and cards contain 12-digit runs that look like Aadhaar. Checking the most specific, longest patterns first gives the right answer without complicated rules.

**Why keep the first spelling?** Restoring is for the end user. Returning the value as they first wrote it is the least surprising choice.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
export function detect(text: string, types: PiiType[] = PRIORITY): PiiMatch[] {
  const accepted: PiiMatch[] = [];
  const overlaps = (s: number, e: number) => accepted.some((m) => s < m.end && m.start < e);
  for (const type of PRIORITY) {
    if (!types.includes(type)) continue;
    for (const m of text.matchAll(new RegExp(PATTERNS[type].source, 'g'))) {
      const start = m.index!, end = start + m[0].length;
      if (type === 'CARD' && !luhnValid(m[0])) continue;
      if (overlaps(start, end)) continue;
      accepted.push({ type, value: m[0], start, end });
    }
  }
  return accepted.sort((a, b) => a.start - b.start);
}

tokenize(text: string, opts = {}): string {
  return replaceMatches(text, detect(text, opts.types), (m) => {
    const key = `${m.type}:${normalizeValue(m.type, m.value)}`;
    let token = this.byKey.get(key);
    if (!token) {
      const n = (this.counters.get(m.type) ?? 0) + 1;
      this.counters.set(m.type, n);
      token = `<${m.type}_${n}>`;
      this.byKey.set(key, token);
      this.byToken.set(token, { type: m.type, value: m.value });
    }
    return token;
  });
}
```

`new RegExp(source, 'g')` makes a fresh regex per call. Sharing one global regex object keeps `lastIndex` between calls and silently skips matches.

## Complexity

- `detect`: O(T × L) regex work for T types over text length L, plus O(M²) for the overlap check with M matches. M is small in practice; an interval tree or sorted sweep makes it O(M log M).
- `redact`, `tokenize`: O(L + M).
- `restore`: O(L).
- Vault memory: O(number of distinct values).

## Common mistakes

1. Replacing matches one by one with `text.replace(value, ...)`, which hits the wrong occurrence and shifts positions.
2. Reusing a global regex object, so `lastIndex` makes later calls miss matches.
3. Redacting every long digit run as a card, which destroys order IDs and invoice numbers. Use Luhn.
4. Restoring with a loop of `replaceAll('<EMAIL_1>', ...)` in the wrong order, or with patterns that let `<EMAIL_1` match inside `<EMAIL_10>`.
5. Giving a new token to each spelling of the same email, so the LLM thinks they are different people.
6. Keeping the vault in a global, long-lived store. It holds the very PII you were protecting. Scope it to the request or conversation and expire it.
7. Forgetting logs, traces and evaluation datasets. Redact before anything is written, not only before the LLM call.
8. Believing regexes catch everything. Names, addresses and free-text health details need an NER model and human review.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| emails with `+`, dots, `.co.in` | Realistic email shapes. |
| phone formats | `+91`, `0`, split and plain forms. |
| positions | `start`/`end` refer to the original text. |
| non-PII left alone | Dates, order numbers, pincodes, a non-Indian-mobile 10-digit number. |
| luhnValid | Checksum, separators, invalid input. |
| card only if Luhn passes | Checksum cuts false positives. |
| PAN and Aadhaar | Formats, first digit rule, same separator, case. |
| no Aadhaar inside a longer run | The lookaround boundaries work. |
| overlap priority and `types` | EMAIL beats PHONE; filtering works. |
| tokenize and restore | Per-type numbering and round trip. |
| same value, same token | Normalisation across calls and spellings; first spelling restored. |
| LLM reply restore | Reordered, repeated, unknown and broken tokens. |
| `<EMAIL_1>` vs `<EMAIL_10>` | Whole-token matching. |
| mappings, clear | Inspection and reset. |

## How to test

```bash
cd practice/ai
npm test -- 067
npx vitest 067                  # watch mode
npx vitest run 067 -t "L2"      # one level
npm run test:solution -- 067
```

## Follow-up questions to expect

- **"How do you catch names and addresses?"** Add an NER model (spaCy, a hosted PII-detection service, or Presidio, which combines NER with patterns). Combine its spans with the regex spans using the same overlap rules.
- **"What if the LLM changes the token, like writing `EMAIL_1` without brackets?"** Tell the model in the system prompt to copy placeholders exactly, use distinctive tokens, check the reply for leftover or malformed placeholders, and retry or fall back when restoring fails.
- **"Where does the vault live in production?"** Server side, keyed by conversation, in memory or an encrypted store with a short time to live. Never send it to the client or the LLM, and never log it.
- **"Redaction or synthetic replacement?"** Placeholders are safe and obvious. Realistic fake values ("Priya, priya@example.com") keep the text natural for the model, but risk being confused with real data later. Pick per use case.
- **"How would you measure quality?"** A labelled set of real-looking examples, recall per PII type (a missed card number is the costly failure) and precision (over-redaction hurts answer quality). Re-run it whenever patterns change.
