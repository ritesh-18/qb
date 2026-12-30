# 071 · Output post-processing

**Topic:** LLM output handling · **Why it matters:** models ignore length limits, run past stop sequences, get cut off mid-sentence or mid-code-block, and wrap JSON in prose. The code between the model and your UI or parser has to fix what it can and report what it can't.

Build output post-processing: sentence-aware truncation, stop-sequence and markdown repair, then format enforcement for bullet lists and JSON, with a report of every fix. Write your code in `src/index.ts`.

```bash
npm test -- 071
npm run test:solution -- 071
```

Lengths are JavaScript string lengths (UTF-16 units), but you must never split an emoji (a surrogate pair).

---

## L1 · Truncate at a sentence boundary within a limit

```ts
const t = 'UPI is instant. It works all day! Is it free? Mostly yes.';
truncateAtSentence(t, 40);                    // 'UPI is instant. It works all day!'
truncateAtSentence('one two three four', 10); // 'one two…'
```

`truncateAtSentence(text, maxChars): string`:

- `maxChars` must be a positive integer, or throw a `RangeError`.
- If `text.length <= maxChars`, return `text` unchanged.
- **Sentence ends:** one or more of `.`, `!`, `?`, optionally followed by closing characters `" ' ” ’ ) ]`, and then whitespace or the end of the text. A single `.` right after one of these words (case-insensitive) is **not** a sentence end: `mr, mrs, ms, dr, prof, sr, jr, vs, e.g, i.e` (the letters and dots directly before the `.`, so `e.g.` checks `e.g`). (Decimals like `3.14` aren't followed by whitespace, so they're never ends.)
- Return the longest prefix that finishes at a sentence end and has length `<= maxChars`, with trailing whitespace removed.
- **If no sentence end fits:** cut at the last whitespace at index `<= maxChars - 1`, trim, and append `…` (one character), so the result is at most `maxChars`.
- **If there's no usable whitespace:** take the first `maxChars - 1` characters (one fewer if that would split a surrogate pair) and append `…`.

## L2 · Strip stop sequences and repair dangling markdown

- `stripStopSequences(text, stops): { text, stopped }`: find the **earliest** occurrence of any non-empty stop string and return the text before it, plus the stop that matched (`null` if none). If two stops start at the same index, the longer one wins.
- `fixDanglingMarkdown(text): { text, fixes }`. First `trimEnd`. Then, in this order:
  1. **Empty bullet:** if the last line is only a list marker (`-`, `*`, `+`, `1.` or `1)`), remove that line → `'removed-empty-bullet'`.
  2. **Incomplete link:** if the text ends with `[label](` plus a URL with no closing `)`, replace it with `label` → `'removed-incomplete-link'`.
  3. **Bold:** count `**` pairs **outside fenced code blocks**. If the count is odd, remove the **last** `**` → `'removed-dangling-bold'`.
  4. **Backtick:** count single backticks (not part of a run like ```` ``` ````) outside fenced code. If odd, remove the last one → `'removed-dangling-backtick'`.
  5. **Fence:** a line starting with ```` ``` ```` opens or closes a fenced block. If one is left open, append `\n` + ```` ``` ```` → `'closed-code-fence'`. An unclosed block counts as code to the end of the text for steps 3 and 4.
- `cleanOutput(text, { stopSequences?, maxChars? }): { text, fixes }` runs: strip stops (`'stripped-stop-sequence'` if one matched) → truncate (`'truncated'` if the text changed) → `fixDanglingMarkdown` (its fixes appended).

## L3 · Enforce a format and report fixes

`enforceFormat(text, spec): { ok, text, fixes, problems }`. `fixes` are changes made; `problems` are things that couldn't be fixed. `ok` is `problems.length === 0`.

**Bullets:** `spec = { kind: 'bullets', min?, max? }`

- A bullet line starts (after optional spaces) with `-`, `*`, `+`, `•`, `1.` or `1)`, then whitespace, then the item text.
- Blank lines are ignored. Other lines (such as "Here are the points:") are dropped → `'removed-non-bullet-lines'`.
- Output each item as `- item` (item trimmed), joined by `\n`. If any bullet line wasn't already exactly in that form → `'normalized-bullets'`.
- More than `max` items: keep the first `max` → `'trimmed-bullets'`.
- No items → problem `'no-bullets'`. Fewer than `min` → problem `'too-few-bullets'`.
- `min < 0`, `max < 1` or `min > max` throws a `RangeError`.
- Fixes are listed in this order: removed lines, normalised, trimmed.

**JSON:** `spec = { kind: 'json', requiredKeys, allowExtraKeys = true }`

1. Trim. If the whole text is a fenced block (```` ```json ... ``` ````), take its inside → `'removed-code-fence'`.
2. If it doesn't start with `{` and end with `}`, take from the first `{` to the last `}` → `'extracted-json'`. No such span → problem `'invalid-json'`.
3. `JSON.parse`. If it fails, remove trailing commas before `}` or `]` and try again → `'removed-trailing-commas'`. Still failing → problem `'invalid-json'`.
4. Each missing required key → problem `` `missing-key:${key}` `` (in `requiredKeys` order).
5. If `allowExtraKeys` is `false`, delete other keys → `'removed-extra-keys'`.
6. Output `JSON.stringify(object)` (compact).

When parsing fails, return the **original** text unchanged.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
