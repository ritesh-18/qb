# 145 · Repeated DNA Sequences (Rabin-Karp): Solution and analysis

## Why interviewers ask this

- **L1 is an easy hash-set question**, which makes it a good warm-up. The real question is what happens when the window is long: do you see that `slice` plus a `Set` hides an O(k) cost per window?
- **It's the standard way to test rolling hashes**, a technique that appears in plagiarism detection, file deduplication, rsync, and content-defined chunking in backup tools.
- **It checks whether you respect hash collisions.** Many candidates trust the hash. Interviewers ask "what if two windows have the same hash?" and expect "verify with a direct comparison".
- **L3 combines two patterns:** binary search on the answer and a rolling-hash check. That combination is a common hard-level move.

**Real-world grounding:** genome tools look for repeated k-mers (substrings of length k) in sequences with billions of letters. `rsync` uses a rolling checksum to find blocks that already exist on the other side. Backup and dedup systems (for example, restic and borg) use rolling hashes to split files into chunks at content-defined boundaries.

**At SDE-2 level, they expect you to:** solve L1 in a few minutes, explain the hidden cost of hashing long strings, write the rolling update without overflow bugs, and handle collisions properly.

## How to recognise this pattern

- "Find repeated / duplicate / common substrings of length k."
- Comparing many windows of the same length in one long string.
- "Longest substring that appears twice / in both strings" (binary search on the length plus a rolling hash).
- Plagiarism or similarity between documents.

Other problems that use it: **Longest Duplicate Substring**, **Longest Common Subpath**, **Distinct Echo Substrings**, **Find Substring With Given Hash Value**.

## The key idea

Treat a window as a number in base B. Sliding the window right by one is arithmetic, not re-reading:

```
window "ACG"  →  h = A·B² + C·B + G         (characters as their codes, all mod P)

slide to "CGT":
  remove A:      h − A·B²
  shift left:    (h − A·B²) · B   =  C·B² + G·B
  add T:         + T              =  C·B² + G·B + T   ✓
```

Precompute `B^(k−1) mod P` once. Each slide is a few multiplications and mods: O(1), no matter how large k is.

**Numbers in JavaScript are 64-bit floats**, exact only up to 2^53. With P around 10^9 and B around 131, `h · B` stays below 1.4 · 10^11 and `charCode · B^(k−1)` below 6.6 · 10^13, so everything is exact. Using P near 2^61 would silently lose precision. The solution uses **two** hashes with different primes and packs them into one 52-bit integer key, so collisions are extremely rare and the key is a fast `Map<number, ...>` lookup.

**Collisions:** on the first hash hit, compare the two windows character by character. Only report if they really match. A genuine collision (same hash, different strings) goes to a slower exact path.

## Approaches

**1. Brute force: compare all pairs of windows.** O(n² · k). Too slow past a few thousand characters.

**2. Better: a set of window strings.** For each i, `s.slice(i, i + k)` into a `Map` of counts. Clean and correct, and great for k = 10. But hashing a string reads all k characters, so it's O(n · k) time, and it keeps up to n strings alive. With k = 20,000 that's billions of character reads.

**3. Optimal for small alphabets and small k: bit-packing.** With 4 letters, each fits in 2 bits, so a 10-letter window is a 20-bit integer. Slide with `((code << 2) | next) & mask`. This is the textbook L1 answer and it's exact (no collisions). It stops working once 2k bits exceeds 32 (or 53).

**4. Optimal in general: rolling polynomial hash (Rabin-Karp).** O(n) expected for any k and any alphabet. Verify on hash hits.

**How to talk through it in an interview:** "For k = 10, a set of substrings is fine, or I can pack each letter into 2 bits and get an exact 20-bit key. For large k, building or hashing each window is O(k), so total O(n · k). A rolling hash updates in O(1) per slide, so the whole scan is O(n). Since hashes can collide, I'll confirm with a direct comparison the first time a hash repeats."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fixed k = 10, DNA | Any correct approach. The solution reuses L2 with k = 10. |
| L2 | Any k, any characters | Double rolling hash packed into one integer key. `Map<key, firstStart>`; on the first repeat, verify and report; afterwards mark the key as confirmed. |
| L3 | Longest duplicate | Binary search the length. "Has a repeat of length L" is monotone: a repeat of length L contains a repeat of length L − 1. Each check is one O(n) L2 scan. |

### Why only verify on the first repeat?

On an all-`A` string, every window has the same hash. Verifying every hit would cost O(k) each, so O(n · k) again. After the first verified repeat, that hash is known to belong to a real repeated string, and further hits don't change the answer. The only possible error is a later window with a different string but the same 52-bit key, and that could only hide a result, not invent one. The chance is about 1 in 2^52 per pair, which is acceptable. If an interviewer wants zero risk, verify every hit and accept the worst case, or use a suffix array.

### Why sort the output?

The order of a hash map is not part of the problem. Sorting makes the output deterministic and testable. Mention that it costs O(r · k log r) for r results, which only matters when there are many.

## Solution

See [`solution/index.ts`](./solution/index.ts). The rolling hash:

```ts
function forEachWindowHash(s: string, k: number, visit: (start: number, key: number) => void): void {
  let h1 = 0, h2 = 0, pow1 = 1, pow2 = 1;
  for (let i = 0; i < k - 1; i++) { pow1 = (pow1 * BASE1) % MOD1; pow2 = (pow2 * BASE2) % MOD2; }
  for (let i = 0; i < s.length; i++) {
    if (i >= k) {                                     // remove the outgoing character
      const out = s.charCodeAt(i - k);
      h1 = (h1 - ((out * pow1) % MOD1) + MOD1) % MOD1;
      h2 = (h2 - ((out * pow2) % MOD2) + MOD2) % MOD2;
    }
    const c = s.charCodeAt(i);                        // shift and add the incoming character
    h1 = (h1 * BASE1 + c) % MOD1;
    h2 = (h2 * BASE2 + c) % MOD2;
    if (i >= k - 1) visit(i - k + 1, h1 * 4_194_304 + (h2 & 0x3fffff)); // 30 + 22 bits, exact
  }
}
```

The binary search for L3:

```ts
let lo = 1, hi = s.length - 1, best = '';
while (lo <= hi) {
  const mid = (lo + hi) >> 1;
  const starts = repeatedStarts(s, mid);
  if (starts.length > 0) { best = s.slice(starts[0]!, starts[0]! + mid); lo = mid + 1; }
  else hi = mid - 1;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findRepeatedDnaSequences` | O(n) | O(n) |
| `findRepeatedSubstrings(s, k)` | O(n) expected, plus O(r · k log r) to build and sort r results | O(n) keys |
| `longestDupSubstring` | O(n log n) expected | O(n) |

## Common mistakes

1. **Trusting the hash without verifying**, which can report a substring that isn't repeated.
2. **Verifying every hit**, which makes repetitive inputs O(n · k).
3. **Overflow.** Multiplying two numbers near 10^9 gives 10^18, beyond 2^53, and JavaScript silently rounds. Keep one factor small (the base or the character code), or use `BigInt` (correct but much slower).
4. **Negative values after subtraction.** In JavaScript `%` keeps the sign, so `(h - x) % P` can be negative. Add `P` before taking the mod.
5. **Counting a repeat twice.** A sequence occurring 3 times must appear once in the output.
6. **Off-by-one on the first window:** the first full window ends at index `k − 1`.
7. **Binary search bounds in L3**: the answer can be at most n − 1, and you must keep the last successful candidate, not the last one tried.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Basic correctness. |
| overlapping occurrences, each once | 11 `A`s has two overlapping windows (mistake 5). |
| short strings, no repeats | Edge cases including exactly one window (mistake 6). |
| random DNA vs brute force | 40 random strings, including a two-letter alphabet with many repeats. |
| several k, invalid k | General k and `RangeError`. |
| random k and alphabets vs brute force | The rolling update is right for every k. |
| n = 200,000, k = 20,000 | A slice-and-hash approach does billions of character reads. A planted copy gives exactly three repeated windows. |
| a long run of one letter | Every window has the same hash; catches mistake 2. |
| non-DNA and accented characters | Uses `charCodeAt`, not a 4-letter mapping. |
| `banana`, `abcd` | L3 classic examples. |
| tiny and uniform strings | `''`, one letter, all equal (mistake 7). |
| random vs brute-force length | Checks the length is maximal and the result really occurs twice. |
| n = 50,000 with a planted repeat | O(n log n) vs O(n²). |

## How to test

```bash
cd practice/dsa
npm test -- 145
npx vitest 145                  # watch mode
npx vitest run 145 -t "L2"      # one level
npm run test:solution -- 145
```

## Follow-up questions to expect

- **"Can you make L3 deterministic, with no hashing?"** Build a **suffix array** with its LCP (longest common prefix) array. The longest repeated substring is the maximum LCP value. Building it takes O(n log n) (or O(n) with SA-IS), and there are no collisions.
- **"The genome is 3 billion letters and doesn't fit in memory."** Stream the input and count k-mers with a hash; to save memory, first pass through a Bloom filter so that k-mers seen only once (most of them) never get a counter. Tools like Jellyfish and KMC count k-mers at genome scale this way, splitting the work by hash across disk partitions or machines.
- **"How does rsync use this?"** The receiver sends a weak rolling checksum and a strong hash for each block of its old file. The sender slides a window over its new file, updates the weak checksum in O(1), and only computes the strong hash when the weak one matches. That's exactly "cheap rolling hash, then verify".
- **"What base and modulus would you pick?"** A prime modulus with a base larger than the alphabet, chosen at random so an attacker can't craft collisions (this matters for hash-flooding attacks on servers). Two independent hashes reduce collision risk further.
- **"Longest common substring of two strings?"** Binary search the length again. For each L, put all window hashes of the first string in a set, then slide over the second and check membership, verifying on hits.
