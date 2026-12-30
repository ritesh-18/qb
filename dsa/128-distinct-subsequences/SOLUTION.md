# 128 · Distinct Subsequences: Solution and analysis

## Why interviewers ask this

- **It's the counting version of the two-string DP.** LCS (122) asks for a maximum, edit distance (129) for a minimum. Here you *count*, and counting has its own traps: base cases are 1 rather than 0, the numbers explode, and double-counting is easy. Interviewers use it to see whether you understand what each cell means rather than pattern-matching a recurrence.
- **The 1-D optimisation has a direction trap.** Collapsing the table into one row only works if you iterate `j` from right to left. Explaining *why* is a very good signal.
- **It shows up in practice.** Counting the ways a pattern can be matched with gaps is used in spam and plagiarism detection, in "gapped" pattern matching for logs, and in bioinformatics. The streaming version (L3) is how you'd run it over a log that never ends.

**At SDE-2 level, they expect you to:** define `ways[i][j]`, explain the two cases (use `s[i]` or skip it), get the base cases right (empty `t` = 1), reduce to one row with the right loop direction, and handle the modulus.

## The key idea

`W(i, j)` = number of ways to form the first `j` characters of `t` from the first `i` characters of `s`.

```text
W(i, 0) = 1                   (empty t: one way, choose nothing)
W(0, j) = 0 for j > 0
W(i, j) = W(i-1, j)                          ← don't use s[i-1]
        + (s[i-1] == t[j-1] ? W(i-1, j-1) : 0)  ← use s[i-1] as the last character of t[0..j)
```

The two cases are disjoint (a pick either uses position `i-1` or it doesn't), so adding them never double-counts.

`s = "babgbag"`, `t = "bag"`:

```text
            ""   b   a   g
   ""        1   0   0   0
   b         1   1   0   0
   a         1   1   1   0
   b         1   2   1   0
   g         1   2   1   1
   b         1   3   1   1
   a         1   3   4   1
   g         1   3   4   5   ← answer 5
```

**One row:** row `i` reads row `i-1` at `j` and `j-1`. If you update `ways[j]` from **right to left**, `ways[j-1]` still holds row `i-1`'s value when you need it. Left to right would let one character of `s` be used twice.

## How to recognise this pattern

- "How many ways" + "subsequence" + two strings. Or any question of the form "count the ways to embed a pattern in a sequence, in order, with gaps".
- The choice at each step of the longer sequence is binary: use this element or skip it.
- Same pattern: **Number of Matching Subsequences**, **Count Subsequences "abc"** (a special case with `t` fixed), **Distinct Subsequences II** (L3's second function), **Number of Ways to Form a Target String Given a Dictionary**.

## Approaches

**1. Brute force.** Try all `2^|s|` subsets of positions and compare. The tests use it up to 13 characters.

**2. Recursion on `(i, j)` with a memo.** `count(i, j)` = ways to form `t[j..]` from `s[i..]`. O(|s|·|t|) states, O(1) each. Recursion depth up to |s|.

**3. Bottom-up table.** O(|s|·|t|) time and space. 20,000 x 1,000 = 20 million cells: fine for time, heavy for memory.

**4. One row, right to left (optimal).** O(|s|·|t|) time, O(|t|) space.

```text
ways = [1, 0, 0, ..., 0]      (length |t| + 1)
for ch in s:
  for j from |t| down to 1:
    if t[j-1] == ch: ways[j] += ways[j-1]
```

**5. Streaming with a position index (L3).** For each character, keep the list of positions in `t` that hold it, largest first. A character of `s` only touches those positions, so the work per character is the number of times it occurs in `t`, not `|t|`.

**How to talk through it:** "For each character of `s` I decide whether it's used. If it matches `t[j-1]`, the ways to finish prefix `j` include the ways to finish prefix `j-1` before it. That gives a table. Each row only uses the row above, so I can keep one array, but I must go right to left so a character isn't used twice in the same row."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Exact count | One row of `number`s, right to left, `ways[0] = 1`. Cap `j` at `i + 1` (you can't match more characters than you've seen). |
| L2 | `% MOD`, 20,000 x 1,000, O(|t|) memory | `Int32Array`, `charCodeAt`, subtract `MOD` instead of `%`. |
| L3 | Streaming; distinct strings | Counter: the same row kept between `push` calls, plus a map from character to positions in `t` (largest first). Distinct strings: a running total and "how many distinct subsequences already end in ch". |

### Why the streaming counter needs positions largest first

It's the same right-to-left rule. If `t = "aa"` and you push one `'a'`, you must update `ways[2]` (using the old `ways[1]`) **before** `ways[1]`. Otherwise the single `'a'` would count as both letters of `t`.

### How `countDistinctSubsequences` works

Let `total` be the number of distinct subsequences so far, **including** the empty one. Appending a character `ch` to every one of them gives `total` subsequences ending in `ch`. Some of those already existed: exactly the distinct subsequences that already end in `ch`. So:

```text
added      = total - endsWith[ch]
endsWith[ch] += added        (now every old subsequence + ch is counted as ending in ch)
total     += added
answer     = total - 1       (drop the empty subsequence)
```

For `"aba"`: start `total = 1`. `a`: added 1 → `{"", a}`. `b`: added 2 → `{.., b, ab}`. `a`: `endsWith[a] = 1`, added `4 - 1 = 3` → `{.., aa, ba, aba}`. Total 7, answer 6.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// L2
const ways = new Int32Array(n + 1);
ways[0] = 1;
for (let i = 0; i < s.length; i++) {
  const code = s.charCodeAt(i);
  for (let j = Math.min(n, i + 1); j >= 1; j--) {
    if (t.charCodeAt(j - 1) === code) {
      const v = ways[j]! + ways[j - 1]!;
      ways[j] = v >= MOD ? v - MOD : v;
    }
  }
}

// L3 counter: only the positions of t that hold this character
push(chunk: string): void {
  for (let i = 0; i < chunk.length; i++) {
    const list = this.positions.get(chunk[i]!);   // largest j first
    if (!list) continue;
    for (const j of list) {
      const v = this.ways[j]! + this.ways[j - 1]!;
      this.ways[j] = v >= MOD ? v - MOD : v;
    }
  }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `numDistinct`, `numDistinctMod` | O(|s| · |t|) | O(|t|) |
| `SubsequenceCounter.push` | O(Σ occurrences in `t` of each pushed character) ≤ O(|chunk| · |t|) | O(|t|) total |
| `countDistinctSubsequences` | O(|s|) | O(alphabet) |

## Common mistakes

1. **`ways[0] = 0`.** An empty `t` matches once. With 0, every answer is 0.
2. **Left-to-right loop in the 1-D version.** One character of `s` gets used for several characters of `t`. `numDistinct('a', 'aa')` would become 1 instead of 0.
3. **Taking the modulus only at the end.** The L1 counts already reach `1.4 * 10^11` for 40 characters; at 20,000 they have thousands of digits.
4. **Counting distinct *strings* in L1.** The question counts *position sets*; `'rabbbit'` gives 3 even though all three results read `'rabbit'`.
5. **Rebuilding the whole answer on every `push`.** That's O(total length · |t|) per call; keep the row between calls.
6. **In `countDistinctSubsequences`, forgetting `+ MOD` before `% MOD`** after a subtraction. JavaScript's `%` keeps the sign, so a negative number stays negative.
7. **Not removing the empty subsequence** from the final distinct count, or removing it twice.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The recurrence, and that position sets are counted (mistake 4). |
| empty `t`, empty `s` | Base cases (mistake 1). |
| `t` longer than `s`, missing letter | Zero cases. |
| all-equal strings, `C(40, 20)` | A closed form; also the largest exact L1 value. |
| random vs brute force | General correctness. |
| L2 vs L1 on small inputs | The modulus doesn't disturb small answers. |
| `C(20000, 1000) mod p` | Big-input correctness and the modulus at every step (mistake 3). |
| random 12,000 x 1,000 | Speed. |
| counter: chunking, empty `t`, random chunk streams | Same answer however the input is split (mistake 2 in its streaming form). |
| 1,000,000-character stream | The position index keeps `push` cheap. |
| distinct subsequences vs brute force, 60 different letters, long input | The `endsWith` bookkeeping and the modulus (mistakes 6 and 7). |

## How to test

```bash
cd practice/dsa
npm test -- 128
npx vitest 128                  # watch mode
npx vitest run 128 -t "L2"      # one level
npm run test:solution -- 128
```

## Follow-up questions to expect

- **"Many patterns against one long text?"** Run one row per pattern, or build an index: for each character, the list of (pattern, position) pairs that hold it. Each text character then updates only the patterns it can extend, like the L3 counter but for many `t`s at once.
- **"Ways where the picked positions are at most k apart?"** The state needs the last picked position, so the simple row no longer works. Use prefix sums over a sliding window of the previous row: `W(i, j) = Σ W(p, j-1)` for `p` in `[i-k, i-1]`.
- **"Return one actual set of positions."** Walk the full table backwards: at `(i, j)`, if `s[i-1] == t[j-1]` and `W(i-1, j-1) > 0`, take position `i-1`; otherwise skip it. With only one row you can't do this; keep the table or recompute.
- **"Is `t` a subsequence of `s` at all?"** Two pointers, O(|s|). Don't run the counting DP for a yes/no question; interviewers notice.
- **"Why not BigInt for exact answers?"** You can, but each addition costs time proportional to the number of digits, and counts have thousands of digits for large inputs. That's why problems ask for a modulus.
