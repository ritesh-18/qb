# 144 · Find All Pattern Occurrences (KMP): Solution and analysis

## Why interviewers ask this

- **It checks whether you know a classic linear-time algorithm**, and more importantly whether you understand *why* it's linear. Interviewers want an explanation of the prefix function, not a memorised loop.
- **It separates "uses `indexOf`" from "knows what `indexOf` costs".** Built-in search is usually fast, but on repetitive inputs (DNA, log lines, binary data) a naive search is O(n · m).
- **The prefix function is a reusable tool.** It also solves shortest palindrome, string period ("is this string a repetition of a smaller one?"), and counting prefix occurrences.
- **Real-world grounding:** text editors' find, `grep`, intrusion detection systems scanning network traffic, and DNA sequence search all need pattern matching that doesn't blow up on repetitive input. Streaming matchers (L3) are how a firewall checks packets for a signature without buffering the whole connection.

**At SDE-2 level, they expect you to:** explain the naive O(n · m) cost and the worst case, describe the prefix function in your own words, write KMP correctly (the `while` fallback is where bugs live), and know at least one alternative (Rabin-Karp, Z-algorithm).

## How to recognise this pattern

- "Find all occurrences" of one fixed pattern, especially with large or repetitive inputs.
- Questions about a string matching **itself**: periods, borders, repeated substrings, shortest palindrome by adding characters to the front.
- A stream where you can't look back.

Other problems that use it: **Find the Index of the First Occurrence in a String**, **Repeated Substring Pattern**, **Shortest Palindrome**, **Longest Happy Prefix** (that's the prefix function's last value).

## The key idea

When a mismatch happens after matching k characters, you already know the last k characters of the text: they're the first k characters of the pattern. So you don't need to re-read them. You only need to know: **what's the longest prefix of the pattern that is also a suffix of what I've matched?** That's `pi[k - 1]`, and you continue from there.

```
pattern:  a b a b c
pi:       0 0 1 2 0          pi[3] = 2 because "abab" ends with "ab", which is also its start

text:     a b a b a b c
          a b a b c          matched 4 ("abab"), then 'a' ≠ 'c'
              a b a b c      fall back to k = pi[3] = 2: "ab" is already matched, no re-reading
                             'a' = pattern[2], continue... match found at index 2
```

**Why it's linear:** `k` (the matched length) goes up by at most one per text character, and every fallback makes `k` smaller. So the total number of fallbacks over the whole run can't exceed n. The same argument makes `prefixFunction` O(m).

Computing the prefix function is KMP run on the pattern against itself:

```
for i in 1..m-1:
  while k > 0 and s[i] != s[k]: k = pi[k-1]
  if s[i] == s[k]: k++
  pi[i] = k
```

## Approaches

**1. Brute force: try every start.** Compare the pattern at each of the n − m + 1 positions.

```
for i in 0..n-m: if text[i..i+m) == pattern: add i
```

O(n · m) worst case: text `aaaa…a`, pattern `aaa…a`. Fine for short patterns, terrible for long repetitive ones.

**2. Better: Rabin-Karp (rolling hash).** Hash each window in O(1) as it slides (see question 145) and compare characters only when the hashes match. O(n + m) expected, but on an all-`a` input every window matches, so verifying each costs O(m) and you're back to O(n · m), unless you trust the hash without checking.

**3. Optimal: KMP.** O(n + m) worst case, no hashing, no collisions. The **Z-algorithm** is an equally good alternative: build `Z` on `pattern + '#' + text` and report positions where `Z == m`.

**How to talk through it in an interview:** "Naive is O(n · m) and the bad case is repetitive text. The waste is that after a partial match I go back and re-read text I've already seen. KMP precomputes, for each prefix of the pattern, how much of it still counts as matched after a mismatch, so the text pointer only moves forward. Both passes are linear because the matched length can only drop as many times as it's grown."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | All occurrences, overlapping | Any correct method passes. After a full match, continue from `pi[m - 1]`, not from 0, so overlapping matches are found. |
| L2 | O(n + m) | Export `prefixFunction`; `findAll` uses it. Guard: empty pattern or `m > n` returns `[]` early. |
| L3 | Streaming | The state of KMP is just one number `k`. A class holding `pi` and `k` processes each character in amortised O(1) with O(m) memory. |

### Why `k = pi[k - 1]` after a full match?

After matching the whole pattern, the next match could start inside this one (`aba` in `ababa`). Falling back to `pi[m - 1]` keeps the overlapping part. Setting `k = 0` would miss every overlapping match.

### Is each `push` O(1)?

Amortised, yes. A single `push` can run the fallback loop several times, but the total number of fallbacks across the whole stream is at most the number of characters pushed. The million-character test confirms it stays fast.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function prefixFunction(s: string): number[] {
  const pi = new Array<number>(s.length).fill(0);
  let k = 0;
  for (let i = 1; i < s.length; i++) {
    while (k > 0 && s[i] !== s[k]) k = pi[k - 1]!;
    if (s[i] === s[k]) k++;
    pi[i] = k;
  }
  return pi;
}

export function findAll(text: string, pattern: string): number[] {
  const m = pattern.length;
  const out: number[] = [];
  if (m === 0 || m > text.length) return out;
  const pi = prefixFunction(pattern);
  let k = 0;
  for (let i = 0; i < text.length; i++) {
    while (k > 0 && text[i] !== pattern[k]) k = pi[k - 1]!;
    if (text[i] === pattern[k]) k++;
    if (k === m) { out.push(i - m + 1); k = pi[k - 1]!; }
  }
  return out;
}
```

`StreamMatcher.push` is the body of that loop with `k` stored on the object.

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| `prefixFunction(s)` | O(m) | O(m) |
| `findAll(text, pattern)` | O(n + m) | O(m) plus the output |
| `StreamMatcher` constructor | O(m) | O(m) |
| `push` | O(1) amortised | O(1) extra |

## Common mistakes

1. **Using `if` instead of `while` for the fallback.** One fallback isn't always enough; you may need to drop several times.
2. **Resetting `k = 0` after a match**, which misses overlapping occurrences.
3. **Starting the prefix-function loop at `i = 0`.** `pi[0]` is always 0, because the only proper prefix of one character is empty. Starting at 0 compares `s[0]` with itself and gives `pi[0] = 1`.
4. **Off-by-one in the reported index:** the match ends at `i`, so it starts at `i - m + 1`.
5. **Assuming `indexOf` in a loop is linear.** It's fast on typical text but O(n · m) on repetitive input, which is exactly what the L2 test uses.
6. **Storing the whole stream in L3** instead of only `k`.
7. **Rabin-Karp without verifying matches**, which can report false positives when two different windows share a hash.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds all start indexes | Basic correctness. |
| overlapping matches | Mistake 2. |
| no match, longer pattern, empty pattern, empty text | Edge cases and early returns. |
| whole text, single characters | Boundaries of the index arithmetic (mistake 4). |
| random strings vs brute force | 300 random cases over a two-letter alphabet, where repeats are common. |
| prefixFunction known examples | Checks the definition, including `pi[0] = 0` (mistake 3). |
| prefixFunction vs brute force | The brute-force definition is written in the test. |
| 200k `a`s with a 100k pattern | The worst case for naive search (mistake 5). |
| near-miss pattern on periodic text | Many long partial matches; forces correct multi-step fallback (mistake 1). |
| stream true at the right moments | Streaming semantics, including overlap. |
| stream vs findAll | Same answers on a 2,000-character random stream. |
| reset | State is cleared completely. |
| invalid input | `RangeError` for an empty pattern and bad `push` arguments. |
| million-character stream | Amortised O(1) per character (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 144
npx vitest 144                  # watch mode
npx vitest run 144 -t "L2"      # one level
npm run test:solution -- 144
```

## Follow-up questions to expect

- **"Search for 10,000 patterns at once."** Running KMP 10,000 times is O(n · patterns). **Aho-Corasick** builds a trie of all patterns with failure links (the prefix function generalised to a trie) and finds every occurrence of every pattern in one O(n + total pattern length + matches) pass. Tools that scan for many fixed strings at once, such as `grep -F` with a pattern file or intrusion detection systems, use this family of algorithms.
- **"Why does `indexOf` usually beat your KMP in practice?"** Engines use tuned algorithms (variants of Boyer-Moore-Horspool, sometimes with SIMD) that skip ahead using the last character of the window. On normal text they look at fewer than n characters. Their weakness is worst-case repetitive input. KMP's strength is the guarantee and the fact that it never moves backwards, which matters for streams.
- **"Find the shortest string that, repeated, gives s."** Let p = n − pi[n−1]. If n is divisible by p, the answer is `s.slice(0, p)`; otherwise it's `s` itself.
- **"Shortest palindrome by adding characters in front."** Compute the prefix function of `s + '#' + reverse(s)`. Its last value is the length of the longest palindromic prefix of `s`. Reverse the remaining suffix and put it in front.
- **"Match with wildcards or approximate matching?"** KMP doesn't extend to `?` wildcards easily. For one-wildcard patterns, use FFT-based matching or bitset algorithms (Shift-Or / Bitap, used by `agrep`), which also handle a small number of errors.
