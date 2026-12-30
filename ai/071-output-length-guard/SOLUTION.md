# 071 · Output post-processing: Solution and analysis

## Why interviewers ask this

- **Raw model output is rarely what your product needs.** An SMS or WhatsApp template has a character limit. A UI card fits three bullets. A downstream service needs JSON with exact keys. A response cut off by `max_tokens` ends mid-word inside an open code block. Every team shipping LLM features writes this layer.
- **It shows whether you validate or trust.** Structured-output features (JSON mode, tool calling with schemas) reduce problems, but don't remove them: older models, other providers, streaming cut-offs and long outputs still break. Interviewers want "parse, repair what's safe, report the rest", not `JSON.parse` in a `try` that swallows errors.
- **It's a careful string-processing exercise.** Sentence boundaries with abbreviations, surrogate pairs, markdown state, and a clear report format.

**What's expected from a 2-year AI engineer:** truncation that reads naturally (L1), safe repairs for the common ways output breaks (L2), and format enforcement that separates fixes from problems so the caller can decide to retry (L3). You should also say when to prevent instead of repair: tighter prompts, `max_tokens`, stop sequences and structured outputs.

## The key idea

### 1. Prefer the biggest natural cut
```
"UPI is instant. It works all day! Is it free? Mostly yes."   limit 40
              ^15               ^33         ^45
sentence ends that fit: 15, 33  → take 33 → "UPI is instant. It works all day!"
```

If no sentence fits, cut at a word and add `…`, so the reader knows text is missing. Only cut mid-word as a last resort, and never through an emoji: a lone surrogate renders as `�`.

### 2. Repairs track state, not just characters
Markdown elements come in pairs. A response cut off by the token limit often leaves one open: a ```` ``` ```` fence, a `**`, a backtick, or a half-written link. Count the pairs **outside code** (inside a code block, `**` is just the power operator) and fix the odd one out. Removing a dangling marker is safer than guessing where it should close, except for code fences, where closing keeps the code readable.

### 3. Fixes vs problems
```
fixes:    things we changed and are confident about (trimmed, normalised, unwrapped)
problems: things we can't fix (missing keys, too few bullets, invalid JSON)
```

The caller decides: show the fixed text, retry the LLM with the problems in the prompt ("you forgot the `temp` key"), or fall back.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Truncation | Sentence end → word + `…` → hard cut; abbreviation list; surrogate-safe. |
| L2 | Stops and markdown | Earliest stop wins; repairs in a fixed order; code regions excluded; pipeline `cleanOutput`. |
| L3 | Format enforcement | Separate `fixes` and `problems`; safe JSON repairs only; original text kept when parsing fails. |

**Why this order in `cleanOutput`?** Strip stop sequences first (everything after them is junk), then truncate (which may cut through markdown), then repair markdown last, because truncation is what usually leaves things dangling.

**Why only trailing-comma repair for JSON?** It's common and unambiguous. Fixing quotes or guessing missing braces can silently change meaning. Beyond simple repairs, retry the model with the parse error, or use the provider's structured-output mode.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Truncation:

```ts
export function truncateAtSentence(text: string, maxChars: number): string {
  if (!Number.isInteger(maxChars) || maxChars < 1) throw new RangeError('maxChars must be a positive integer');
  if (text.length <= maxChars) return text;

  const fit = sentenceEnds(text).filter((e) => e <= maxChars);
  if (fit.length > 0) {
    const cut = text.slice(0, fit[fit.length - 1]).trimEnd();
    if (cut.length > 0) return cut;
  }
  const room = maxChars - 1;
  const lastSpace = text.slice(0, room + 1).search(/\s\S*$/);
  if (lastSpace > 0) {
    const cut = text.slice(0, lastSpace).trimEnd();
    if (cut.length > 0) return cut + '…';
  }
  let end = room;
  const code = text.charCodeAt(end - 1);
  if (end > 0 && code >= 0xd800 && code <= 0xdbff) end--; // don't split an emoji
  return text.slice(0, end) + '…';
}
```

Sentence ends use `/[.!?]+["'”’)\]]*(?=\s|$)/g`, then skip a single `.` that follows a known abbreviation.

JSON enforcement, the important part:

```ts
try {
  value = JSON.parse(body);
} catch {
  const repaired = body.replace(/,\s*([}\]])/g, '$1');
  try { value = JSON.parse(repaired); fixes.push('removed-trailing-commas'); }
  catch { return { ok: false, text, fixes, problems: ['invalid-json'] }; }
}
```

## Complexity

All functions are O(L) in the text length, except:

- `stripStopSequences`: O(S × L) for S stop strings (one `indexOf` each). Aho-Corasick makes it O(L) for many stops.
- `fixDanglingMarkdown`: O(L × F) for F fenced blocks, because of the `inCode` check per position. A sorted sweep makes it O(L).
- `enforceFormat`: O(L) plus `JSON.parse`.

## Common mistakes

1. `text.slice(0, max)`: cuts mid-word and through emoji.
2. Treating every `.` as a sentence end, so "Dr." and "e.g." end sentences, or treating `3.14` as two sentences.
3. Ignoring the ellipsis's own length and returning `maxChars + 1` characters.
4. Counting `**` inside code blocks and "fixing" valid code.
5. Stripping only the first stop sequence in the list instead of the earliest in the text.
6. `JSON.parse` on the raw reply, failing on "Sure! Here's the JSON:" every time.
7. Aggressive JSON "repair" that changes meaning. Prefer retrying with the error message.
8. Returning only the fixed text. Without `fixes` and `problems`, nobody can measure how often the model misbehaves.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| unchanged when it fits | Fast path; boundary at exactly `maxChars`. |
| longest whole sentences | The main rule, with `.`, `!` and `?`. |
| abbreviations, decimals, quotes | Sentence detection edge cases. |
| word cut, hard cut, emoji | Fallbacks; ellipsis length; surrogate pairs. |
| bad limit | `RangeError`. |
| stop sequences | Earliest wins; empty stops ignored. |
| code fence | Closed when open; untouched when balanced. |
| bold and backtick | Removed when dangling; ignored inside fenced code. |
| link and empty bullet | Typical cut-off endings. |
| cleanOutput | Pipeline order and fix reporting. |
| bullets: preamble, markers, max | Normalisation and fix order. |
| bullets: clean, too few, none, invalid limits | Problems vs fixes; validation. |
| JSON: prose and fences | Extraction and unwrapping. |
| JSON: trailing commas, extra keys | Safe repairs. |
| JSON: invalid input | Original text kept; problems reported. |

## How to test

```bash
cd practice/ai
npm test -- 071
npx vitest 071                  # watch mode
npx vitest run 071 -t "L2"      # one level
npm run test:solution -- 071
```

## Follow-up questions to expect

- **"Why not just set `max_tokens`?"** It limits tokens, not characters, and it cuts mid-sentence. Use it as a hard ceiling for cost, ask for a length in the prompt, and still truncate cleanly afterwards.
- **"How do you handle streaming?"** Buffer until a sentence end before showing text, watch for stop sequences that can span chunks (keep the last `maxStopLength - 1` characters unflushed), and run the markdown repair on the final text.
- **"When do you retry instead of repair?"** When `problems` is non-empty and the output feeds code (missing keys, invalid JSON). Retry once or twice with the specific error in the prompt, then fall back to a safe default. Log every retry so you can see the rate.
- **"How would you validate the JSON values, not just keys?"** A schema validator such as Zod or JSON Schema (Ajv), which also gives precise error messages to send back to the model.
- **"What about non-English text?"** Use `Intl.Segmenter` with `granularity: 'sentence'` for sentence boundaries in other languages, such as the `।` danda in Hindi, and count graphemes rather than UTF-16 units for user-visible limits.
