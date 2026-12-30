# 119 · Word Break: Solution and analysis

## Why interviewers ask this

- **It's the standard "prefix DP over a string".** The question "can the first `i` characters be split?" has a yes/no answer that depends on shorter prefixes. Once you see this, many string problems (Decode Ways, Palindrome Partitioning, Concatenated Words) look the same.
- **It separates people who memoise from people who don't.** The natural recursive solution is exponential on inputs like `"aaaa…ab"`. Interviewers usually give that input on purpose. Recognising the overlapping subproblems and fixing them is the main point.
- **The complexity discussion is subtle.** The usual DP is O(n²) split points with an O(n) slice each, so O(n³) in the worst case. Bounding the inner loop by the longest word, or using a trie, brings it down. SDE-2 candidates are expected to discuss this, not just write the DP.
- **Real use:** splitting hashtags and domain names into words (`#throwbackthursday`, `expertsexchange.com`), segmenting text in languages written without spaces such as Chinese, Japanese and Thai, and tokenisers that split text into known sub-word pieces.

**At SDE-2 level, they expect you to:** write the DP, explain why plain recursion blows up, bound the work by the longest word (or use a trie), and handle the "return all sentences" follow-up with pruning and memoisation.

## The key idea

`ok[i]` means "the suffix starting at `i` can be split into words". The suffix is splittable if some dictionary word starts at `i` and the rest after it is splittable:

```
ok[n] = true                     (the empty suffix)
ok[i] = some j in (i, i + L] where s[i..j) is a word and ok[j]
```

Example: `s = "catsanddog"`, words `cat, cats, and, sand, dog`:

```
 i     : 0  1  2  3  4  5  6  7  8  9  10
 char  : c  a  t  s  a  n  d  d  o  g
 ok[i] : T  F  F  T  T  F  F  T  F  F  T
         │        │  │           └ "dog" + ok[10]
         │        │  └ "and" + ok[7]
         │        └ "sand" + ok[7]
         └ "cat" + ok[3], or "cats" + ok[4]
```

Each position only looks at `j` up to `L` characters ahead, because no word is longer than `L`.

## How to recognise this pattern

- A string must be cut into pieces, each piece must satisfy a rule (in a dictionary, a palindrome, a valid code), and you want yes/no, a count, a minimum, or all splits.
- The answer for a prefix (or suffix) depends only on where the last (or first) cut is.

Related problems: **Decode Ways** (116), **Palindrome Partitioning II** (115's L3), **Concatenated Words** (which dictionary words are made of other words), **Extra Characters in a String** (minimise leftover characters), **Word Break II** (L3 here).

## Approaches

**1. Plain recursion: exponential.** Try every word that matches at the start, recurse on the rest. On `"aaaa…ab"` with `a, aa, aaa…`, it explores every composition of the `a`s before failing at the `b`.

**2. Memoised recursion: O(n × L) lookups.** Cache `canBreak(i)`. Each start position is solved once. Recursion depth up to `n`, which can overflow the stack on 50,000 characters.

**3. Bottom-up DP with all split points: O(n²) lookups.** The common textbook version: `dp[i] = some j < i with dp[j] and word(s[j..i))`. Correct, but with `j` scanning from 0 it does about n²/2 slices of growing length on long strings. On the 30,000-character trap it takes minutes.

**4. Bottom-up DP bounded by `L`: O(n × L) lookups.** Only check pieces no longer than the longest word. This is the L2 answer.

**5. Trie walk: O(n × L) character steps, no slicing.** Put the words in a trie (a tree where each edge is a character). From each position, walk the trie character by character; every node marked "end of word" gives a candidate `j`. This avoids creating substrings and stops early as soon as no word continues.

How to talk through it: "Plain recursion tries the same suffix many times, so I'll memoise or go bottom-up. `ok[i]` says whether the suffix from `i` can be split. To fill it I only need to try pieces up to the longest word, so it's O(n × L) lookups. If slicing cost matters, I'd use a trie."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes/no answer | Suffix DP with a `Set` for O(1) average lookups. Ignore `''` words. |
| L2 | 50,000 characters, exponential traps | Bound the inner loop by the longest word length `L`. Iterative, so no stack overflow. |
| L3 | All sentences, sorted | Fill the suffix table first, then DFS from 0 only into positions with `ok[j]`, memoising the sentence lists per position. |

### Why the suffix table makes L3 safe

Without pruning, the "all sentences" search on `"aaa…ab"` explores an exponential number of partial splits, all of which fail at the `b`. With `ok[]` computed first, `ok[0]` is false and we return `[]` immediately. More generally, every branch we enter is guaranteed to produce at least one sentence, so the work is proportional to the size of the output (plus the O(n × L) table).

### Why suffixes and not prefixes?

Either works for L1. Suffixes make L3 natural: `build(i)` returns the sentences for `s[i..]`, and a sentence for `i` is a word followed by a sentence for `j`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function suffixTable(s: string, dict: Set<string>, maxLen: number): Uint8Array {
  const n = s.length;
  const ok = new Uint8Array(n + 1);
  ok[n] = 1;
  for (let i = n - 1; i >= 0; i--) {
    const limit = Math.min(n, i + maxLen);
    for (let j = i + 1; j <= limit; j++) {
      if (ok[j] && dict.has(s.slice(i, j))) { ok[i] = 1; break; }
    }
  }
  return ok;
}

// L3
const build = (i: number): string[] => {
  if (i === s.length) return [''];
  if (memo.has(i)) return memo.get(i)!;
  const out: string[] = [];
  for (let j = i + 1; j <= Math.min(s.length, i + maxLen); j++) {
    if (!ok[j]) continue;                         // prune dead ends
    const word = s.slice(i, j);
    if (!dict.has(word)) continue;
    for (const rest of build(j)) out.push(rest === '' ? word : `${word} ${rest}`);
  }
  memo.set(i, out);
  return out;
};
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `wordBreak` | O(n × L) lookups, each O(L) to slice and hash, so O(n × L²) character work | O(n) plus the dictionary |
| `wordBreakAll` | O(n × L²) for the table, plus O(total output size) | O(output) for the memoised lists |

With a trie, the character work for `wordBreak` drops to O(n × L).

## Common mistakes

1. **Plain recursion.** Exponential on `"aaa…ab"`.
2. **Greedy: take the longest (or shortest) matching word.** `"aaaaaaa"` with `aaaa, aaa` and `"cars"` with `car, ca, rs` both break a greedy approach.
3. **Scanning every split point `j < i` from 0.** O(n²) slices of large strings; it times out on long inputs.
4. **Not ignoring the empty word.** `''` matches at every position and can cause infinite recursion (a word of length 0 doesn't move the index).
5. **L3 without pruning or memo.** Fine for the examples, but the `"aaa…ab"` case never finishes.
6. **L3 output format.** Extra spaces at the end, or a different order. Build sentences consistently and sort at the end.
7. **Returning `false` for an empty string.** Zero words is a valid split.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `leetcode`, `applepenapple`, `catsandog` | The basic behaviour, including word reuse. |
| empty string, empty dictionary, `''` as a word | Base cases (mistakes 4, 7). |
| `aaaaaaa`, `goalspecial`, `cars` | Greedy fails (mistake 2). |
| case and whole-string | Exact matching. |
| random inputs vs brute force | Seeded comparison with plain recursion on small strings. |
| 30,000 `a`s + `b` | The exponential trap, and too slow for an unbounded O(n²) DP (mistakes 1, 3). |
| 50,000-character sentence, 1,000 words | Realistic scale, plus a version with one bad character at the end. |
| alternating strings | Long inputs where only the length rules out a split. |
| a 5,000-character word | Long words are handled. |
| `catsanddog`, `pineapplepenapple` | All sentences, sorted. |
| no split / empty string in L3 | `[]` and `['']`. |
| random L3 vs brute force | Every sentence matches the brute-force list. |
| 150 `a`s + `b` in L3 | Pruning (mistake 5). |
| 89 splits of ten `a`s | Every split is found once (a Fibonacci count). |

## How to test

```bash
cd practice/dsa
npm test -- 119
npx vitest 119                  # watch mode
npx vitest run 119 -t "L2"      # one level
npm run test:solution -- 119
```

## Follow-up questions to expect

- **"The dictionary has a million words."** A trie keeps lookups proportional to the piece length and lets you stop as soon as no word continues. For memory, use a compressed trie (radix tree) or a DAWG (a trie that also shares common suffixes). Spell checkers and autocomplete systems use these.
- **"Split into the fewest words" or "the most likely sentence".** Change the DP from "any" to "min": `best[i] = 1 + min over valid j of best[j]`. For the most likely sentence, give each word a log-probability and maximise the sum. That's how word segmentation for languages without spaces works in practice, often with a language model scoring the candidates.
- **"Characters may be left over; minimise them."** `best[i] = min(best[i + 1] + 1, min over words starting at i of best[j])`. That's "Extra Characters in a String".
- **"The string is a stream (for example, typed one character at a time)."** Keep the set of positions where a word could end; with a trie, keep the active trie nodes. Each new character advances them. That's the idea behind the Aho–Corasick algorithm for matching many words at once.
- **"How big can the L3 output get?"** Exponential: `"aaaa…a"` (n letters) with `a` and `aa` has Fibonacci(n + 1) sentences. Say this before you start, and offer a generator that yields sentences one by one, or a count instead of a list.
