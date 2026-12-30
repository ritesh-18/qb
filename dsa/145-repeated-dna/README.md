# 145 · Repeated DNA Sequences (Rabin-Karp)

**Topic:** rolling hash · **Asked at:** Amazon, Google, LinkedIn, Microsoft, and bioinformatics teams

A DNA string is made of the letters `A`, `C`, `G` and `T`. Find every 10-letter sequence that appears more than once. Then generalise to any window length k, where copying each window to compare it gets too slow, and use a **rolling hash** (the Rabin-Karp idea) to compare windows in O(1). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 145                  # your code
npm run test:solution -- 145     # the reference solution
```

**Output:** a list of distinct substrings, sorted with JavaScript's default `sort()`. A substring counts as repeated if it starts at two or more different positions; the occurrences may overlap.

**Constraints:** string length up to 200,000. In L2, k can be as large as the string.

---

## L1 · Repeated 10-letter sequences

```ts
findRepeatedDnaSequences('AAAAACCCCCAAAAACCCCCCAAAAAGGGTTT');
// ['AAAAACCCCC', 'CCCCCAAAAA']
findRepeatedDnaSequences('AAAAAAAAAAA');   // ['AAAAAAAAAA']  (11 letters: two overlapping windows)
findRepeatedDnaSequences('AAAAAAAAAA');    // []              (only one window)
```

```ts
export function findRepeatedDnaSequences(s: string): string[];
```

- Each repeated sequence appears once in the output, however many times it occurs.
- Strings shorter than 11 letters can't have a repeat.

## L2 · Any window length, with a rolling hash

```ts
export function findRepeatedSubstrings(s: string, k: number): string[];

findRepeatedSubstrings('banana', 2); // ['an', 'na']
findRepeatedSubstrings('banana', 3); // ['ana']
```

- Works for any characters (compare UTF-16 code units, using `charCodeAt`), not just DNA.
- `k` must be a positive integer, or it throws a `RangeError`. If `k > s.length`, return `[]`.
- **Time must be O(n) expected, independent of k.** The tests use n = 200,000 and k = 20,000, with a limit of 1.5 seconds. Taking `s.slice(i, i + k)` for every window and putting it in a `Set` costs O(n · k) character work, about 4 billion steps here.
- Hash each window as a polynomial in a base B, modulo a prime, and update it in O(1) when the window slides: remove the outgoing character's contribution, multiply by B, add the incoming character.
- Two different strings can share a hash (a **collision**). Never report a substring because of a hash match alone: confirm it with a real comparison. The all-`A` test checks that confirming doesn't make you slow when every window has the same hash.

## L3 · Longest duplicated substring

```ts
export function longestDupSubstring(s: string): string;

longestDupSubstring('banana');  // 'ana'
longestDupSubstring('abcd');    // ''
longestDupSubstring('aaaaa');   // 'aaaa'
```

- Return a substring of **maximum length** that occurs at least twice (occurrences may overlap). If several have that length, return any of them. If nothing repeats, return `''`.
- Hint: if some length L has a repeat, so does every shorter length. That lets you **binary search** on L, using L2's check for each candidate length.
- The tests use n = 50,000 with a planted repeat of about 3,000 letters, with a limit of 1.5 seconds. Comparing every pair of positions is O(n²) or worse.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
