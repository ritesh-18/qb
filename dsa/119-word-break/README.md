# 119 · Word Break

**Topic:** 1-D dynamic programming over string prefixes · **Asked at:** Google, Amazon, Meta, Microsoft, Bloomberg, Uber

Given a string with no spaces and a dictionary of words, decide whether the string can be split into a sequence of dictionary words. Words may be reused. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 119                  # your code
npm run test:solution -- 119     # the reference solution
```

---

## L1 · Can it be split?

```ts
export function wordBreak(s: string, words: string[]): boolean;
```

```ts
wordBreak('leetcode', ['leet', 'code']);                          // true
wordBreak('applepenapple', ['apple', 'pen']);                     // true  (apple is reused)
wordBreak('catsandog', ['cats', 'dog', 'sand', 'and', 'cat']);   // false
wordBreak('', ['a']);                                             // true  (zero words)
```

- **Input:** `s` is any string. `words` is a list of strings; duplicates are allowed and the empty string `''` must be ignored (it can never help).
- **Output:** `true` if `s` equals a concatenation of one or more dictionary words (or zero words, when `s` is empty), otherwise `false`.
- Matching is exact and case-sensitive.

## L2 · O(n × L) on long strings

- Let `n = s.length` and `L` = the length of the longest dictionary word. Your solution must run in about **O(n × L)** dictionary lookups (each lookup costs up to O(L) for the slice and hash).
- Strings go up to 50,000 characters and dictionaries up to 1,000 words. The tests include the classic trap `"aaaa…ab"` with words `a`, `aa`, `aaa`, … (exponential for plain recursion, and very slow for a DP that tries every split point `j < i`). Each test must finish well under 1.5 seconds.
- Dictionary words can be long (thousands of characters); that's fine as long as you bound the work per position by `L`.

## L3 · Every sentence

```ts
export function wordBreakAll(s: string, words: string[]): string[];
```

- Return **every** way to split `s` into dictionary words, as sentences with single spaces between words, **sorted** with the default JavaScript string sort.
- If no split exists, return `[]`. For an empty `s`, return `['']` (one sentence with zero words).
- The number of sentences can be exponential, so the tests keep it small. But a string with **no** valid split, like `"aaa…ab"`, must still return `[]` quickly: prune positions from which the rest of the string can't be split.

```ts
wordBreakAll('catsanddog', ['cat', 'cats', 'and', 'sand', 'dog']);
// ['cat sand dog', 'cats and dog']
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
