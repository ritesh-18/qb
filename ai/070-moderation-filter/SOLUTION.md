# 070 · Moderation filter: Solution and analysis

## Why interviewers ask this

- **Cheap first-pass moderation is standard.** Chat apps, comment sections and LLM products run a local blocklist before calling a moderation model (such as OpenAI's moderation endpoint, Google's Perspective API or Llama Guard). The blocklist catches the obvious cases in microseconds and keeps cost down.
- **It's famous for going wrong both ways.** Naive substring matching blocks innocent words: the "Scunthorpe problem" is named after an English town whose residents were blocked by AOL's filter in 1996. Naive exact matching misses `1d10t` and `i d i o t`. Interviewers want to see you handle both.
- **Policy is more than yes or no.** Real moderation has categories (violence, insult, sexual, self-harm), severities, and context: "kill the process" is a tech question. Mapping that to allow, flag or block is the product decision.

**What's expected from a 2-year AI engineer:** correct Unicode-aware word boundaries (L1), a normalisation that maps matches back to original positions (L2), and a configurable policy with an allowlist (L3). Then honesty about limits: blocklists don't understand meaning, so you combine them with a classifier and human review.

## The key idea

### 1. Boundaries, not substrings
`(?<![\p{L}\p{N}])term(?![\p{L}\p{N}])` with the `u` flag. JavaScript's `\b` only knows ASCII letters, so it breaks on Hindi, accented names and emoji-adjacent text.

### 2. A skeleton with a position map
```
original:  y o u   1 d 1 0 t !
index:     0 1 2 3 4 5 6 7 8 9
skeleton:  y o u ı d ı o t          (space and ! dropped, 1→ı, 0→o)
from:      0 1 2 4 5 6 7 8
```

Search the skeleton, then map the match back: skeleton positions 3 to 7 → original `[4, 9)` = `1d10t`. Check the original characters at 3 (a space) and 9 (`!`): neither is a letter, so it's a whole-word match.

The `1` maps to a marker that the term regex accepts as either `i` or `l`, because leetspeak uses it for both.

### 3. Stretched letters without breaking double letters
Collapsing all repeats would make `good` match `god`. Instead, each single letter in a term accepts exactly 1 or 3+ copies (`o(?:oo+)?`), and a double letter accepts 2+ (`l{2,}`). Normal spelling stays exact, and exaggerated stretching is caught.

### 4. Allowlist by containment
Find allowlisted phrases with the strict L1 rules. Drop a match only if it lies entirely inside one of them. "kill the process, then kill him" keeps the second "kill".

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Blocklist | Unicode lookarounds; multi-word terms with `\s+`; positions; mask. |
| L2 | Obfuscation | Skeleton plus position map; leet table; 1-or-3+ repeat rule; boundary check in the original text. |
| L3 | Policy | Severity ranks; sorted categories; `blockAt`; allowlist by span containment. |

**Why check boundaries in the original, not the skeleton?** The skeleton has no spaces, so every word touches the next. Only the original text knows where words start and end.

**Why is obfuscation opt-in?** It raises recall and also the false-positive risk (separators are dropped, so letters from neighbouring words can line up). Products usually enable it for user-generated content and measure the false positives.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The skeleton search:

```ts
function findSkeleton(text: string, re: RegExp): Array<[number, number]> {
  const sk = buildSkeleton(text);
  const out: Array<[number, number]> = [];
  const r = new RegExp(re.source, re.flags);
  let m: RegExpExecArray | null;
  while ((m = r.exec(sk.s))) {
    const start = sk.starts[m.index]!;
    const end = sk.ends[m.index + m[0].length - 1]!;
    const before = start > 0 ? text[start - 1]! : '';
    const after = end < text.length ? text[end]! : '';
    if (!WORDISH.test(before) && !WORDISH.test(after)) {
      out.push([start, end]);
      r.lastIndex = m.index + m[0].length;
    } else {
      r.lastIndex = m.index + 1; // try again from the next position
    }
  }
  return out;
}
```

And the term regex with the repeat rule:

```ts
src += n === 1 ? `${cls}(?:${cls}${cls}+)?` : `${cls}{${n},}`;
```

## Complexity

Let `L` be the text length and `T` the number of terms.

- Plain `check`: O(T × L) regex scanning.
- Obfuscated `check`: O(L) to build the skeleton, then O(T × L) scanning. A failed boundary retries from the next position, which is still linear for short terms.
- Allowlist: O(A × L) for A phrases, plus O(M × K) containment checks for M matches and K allowed spans.
- For thousands of terms, compile them into one Aho-Corasick automaton (a trie that finds all terms in a single pass) instead of T regexes.

## Common mistakes

1. Substring matching: `text.includes(term)` flags "class", "assistant" and "Scunthorpe".
2. Using `\b`, which is ASCII-only and fails on non-English text.
3. Normalising the text and then reporting positions in the normalised string, so `mask` stars the wrong characters.
4. Collapsing every repeated letter, so `good` matches `god` and `hello` matches `helo` terms.
5. An allowlist that disables the term everywhere once the phrase appears anywhere in the text.
6. One global severity, so a mild insult gets the same treatment as a threat.
7. Treating the blocklist as complete moderation. It can't see "I know where you live" as a threat.
8. Hard-coding terms in code. Keep them in config so the trust and safety team can update them without a deploy.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| whole-word, case-insensitive, positions | L1 contract. |
| Scunthorpe cases | Boundaries work. |
| multi-word and repeated matches | Flexible whitespace; overlapping terms kept; sort order. |
| mask | Same-length masking. |
| clean text, empty term | Default result shape; validation. |
| off by default | Obfuscation is opt-in. |
| leetspeak | Leet table, including `1` as i or l, `@$$`. |
| spacing and punctuation | Original span reported and masked. |
| stretched vs double letters | The 1-or-3+ rule. |
| boundaries after normalising | No false positives from the skeleton. |
| severity, categories, action | Policy output. |
| blockAt | Configurable threshold. |
| allowlist | Context phrases suppress only their own span. |
| allowlist with obfuscation | Other occurrences still count. |

## How to test

```bash
cd practice/ai
npm test -- 070
npx vitest 070                  # watch mode
npx vitest run 070 -t "L2"      # one level
npm run test:solution -- 070
```

## Follow-up questions to expect

- **"How does this fit with an ML moderation model?"** Blocklist first (cheap, explainable, catches known slurs), then a classifier for meaning (threats, harassment, self-harm), then human review for borderline cases. Feed reviewed cases back into both.
- **"How do you handle Hindi, Hinglish and other languages?"** Separate term lists per language and script, transliteration variants (Hinglish written in Latin script), Unicode normalisation (NFKC) and confusable-character mapping (Cyrillic `а` vs Latin `a`).
- **"How do you scale to 10,000 terms?"** Compile them into an Aho-Corasick automaton over the skeleton and run boundary checks on its hits. One pass over the text, whatever the number of terms.
- **"How do you measure false positives?"** Sample allowed and flagged traffic, label it, and track precision and recall per category. Watch appeals and complaints; a spike after a list change usually means a bad term.
- **"Should LLM outputs go through this too?"** Yes. Models can produce slurs or unsafe text, especially when users push them. Run the same filter, usually with stricter `blockAt`, on the output stage of the guardrails pipeline.
