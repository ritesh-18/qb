# 070 · Moderation filter

**Topic:** content safety · **Why it matters:** a fast local blocklist is the first moderation layer in most chat products. It runs before (and is much cheaper than) a moderation model, and it has to cope with users who write `1d10t` or `i d i o t` without flagging words like "class" or "assistant".

Build a blocklist filter with proper word boundaries, then obfuscation handling, then severities, categories and an allowlist for innocent phrases. Write your code in `src/index.ts`.

```bash
npm test -- 070
npm run test:solution -- 070
```

---

## L1 · Blocklist with word boundaries

```ts
const f = new ModerationFilter({ terms: ['idiot', 'go to hell'] });
f.check('You are an IDIOT.');
// { flagged: true, action: 'flag', maxSeverity: 'medium', categories: ['general'],
//   matches: [{ term: 'idiot', category: 'general', severity: 'medium', start: 11, end: 16, text: 'IDIOT' }] }
f.mask('you idiot');  // 'you *****'
```

- `new ModerationFilter({ terms })`. A term is a string or a `TermConfig` (`{ term, category?, severity? }`, see L3). Terms are trimmed and lowercased. A term with no letter or digit throws a `RangeError`.
- `check(text): ModerationResult`:
  - Matching is case-insensitive and on **whole words**: the character before and after a match must not be a Unicode letter or digit. So `ass` doesn't match "class", "assistant" or "assess".
  - A multi-word term matches with **any run of whitespace** between its words (`go   to\nhell`).
  - Every occurrence of every term is a match `{ term, category, severity, start, end, text }`, where `text = original.slice(start, end)`. Overlapping matches from different terms are all kept (`go to hell` and `hell`).
  - Sort matches by `start`, then longer first.
  - `flagged` is `matches.length > 0`. With no matches: `action: 'allow'`, `maxSeverity: null`, `categories: []`.
- `mask(text)` replaces every character inside any match with `*` (same length as the original).

## L2 · Obfuscation: leetspeak, spacing, stretched letters

With `detectObfuscation: true` (default `false`), match on a normalised "skeleton" of the text instead:

1. **Skeleton:** walk the text; lowercase each character; map leetspeak `0→o, 3→e, 4→a, 5→s, 7→t, @→a, $→s`, and `1→` "i or l"; keep letters and digits; **drop everything else** (spaces, `.`, `-`, `_`, ...). Remember, for each skeleton character, where it came from in the original.
2. **Stretched letters:** where the term has a single letter, the text may have exactly 1 copy or **3 or more** (`stuuupid`), but not 2. So `god` doesn't match "good", while `gooood` does. Where the term has a double letter (`hell`), the text needs at least 2.
3. **Boundaries:** map the skeleton match back to the original span. The original characters just before and just after the span must not be a letter, a digit, `@` or `$`. If the boundary check fails, try again from the next skeleton position.
4. Report the **original** span: `i d i o t` matches with `text: 'i d i o t'`, and `mask` stars the whole span, spaces included.

The word-boundary guarantees from L1 must still hold: "class", "assess", "hello", "she'll", "Hellman" and "glass hole" are clean.

## L3 · Severity categories and allowlist context

- `TermConfig`: `category` defaults to `'general'`, `severity` (`'low' | 'medium' | 'high'`) defaults to `'medium'`.
- `ModerationResult` also has:
  - `maxSeverity`: the highest severity among matches, or `null`.
  - `categories`: distinct categories of the matches, sorted.
  - `action`: `'allow'` with no matches; `'block'` if `maxSeverity >= blockAt`; otherwise `'flag'`. `blockAt` is an option, default `'high'`.
- `allowlist: string[]` option: innocent phrases such as `'kill the process'` or `'photo shoot'`. Find them in the original text with the **L1 rules** (case-insensitive, whole words, flexible whitespace). A match that lies **entirely inside** an allowlisted occurrence is dropped. Other occurrences of the same term elsewhere in the text still count.
- `mask` uses the same filtered matches.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
