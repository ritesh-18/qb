# 116 · Decode Ways: Solution and analysis

## Why interviewers ask this

- **It's Climbing Stairs with rules.** You still take "one step" (one digit) or "two steps" (two digits), but each step is only allowed when the digits form a valid code. Interviewers use it to see if you can adapt a known recurrence to conditions, especially the zeros.
- **Zeros are where people fail.** `"10"`, `"100"`, `"06"` and `"30"` each break a different careless solution. An interviewer will usually feed you one of these after you say you're done. Testing them yourself first is a strong signal.
- **The wildcard follow-up (L3) tests careful case analysis.** You must count how many digit pairs each pattern can stand for (`*6` → 2 ways, `2*` → 6 ways). It's the kind of fiddly-but-precise work that real parsers and validators need.
- **It's a parsing problem.** Counting the ways to split input into valid tokens is the basis of ambiguity detection in tokenisers and protocol decoders.

**At SDE-2 level, they expect you to:** write the O(n) / O(1) solution with correct zero handling and no hints, and work through the wildcard version with a clear table of cases.

## The key idea

Let `ways(i)` be the number of decodings of the first `i` characters. The last piece is either one digit or two digits:

```
ways(i) = (s[i-1] is '1'..'9'          ? ways(i-1) : 0)
        + (s[i-2..i-1] is '10'..'26'   ? ways(i-2) : 0)
ways(0) = 1   (the empty prefix: one way to decode nothing)
```

Worked example, `s = "226"`:

```
 i        : 0   1    2     3
 prefix   : ''  2    22    226
 ways(i)  : 1   1    2     3
                     │     └ '6' ok → ways(2)=2, '26' ok → ways(1)=1   → 3
                     └ '2' ok → ways(1)=1, '22' ok → ways(0)=1          → 2
```

Only the last two values are needed, so two variables are enough. Note that inside the recurrence the empty prefix counts as 1, but the function returns 0 for an empty input, as the README asks. Keep those two ideas separate.

## How to recognise this pattern

- Splitting a sequence into pieces, where each piece must satisfy a local rule, and you count or optimise over splits.
- The rule only looks at the last one or two (or `k`) characters.

Related problems: **Climbing Stairs** (111, no rules), **Word Break** (119, pieces from a dictionary), **Decode Ways II** (the L3 here), **Count Number of Texts** (phone keypad presses, same idea with up to 4-digit pieces).

## Approaches

**1. Plain recursion: O(2^n).** At each position try one digit and two digits. Exponential, because the same suffix is solved many times.

**2. Memoised recursion: O(n) time, O(n) space.** Cache by start index. Recursion depth is `n`, which overflows the stack for a million digits.

**3. Bottom-up with two variables: O(n) time, O(1) space.** The answer for L1 and L2.

How to talk through it: "This looks like Climbing Stairs: the last piece is one or two digits. The difference is that a piece is only allowed if it's a valid code, so each term in the sum gets a condition. A single digit is valid if it isn't 0. A pair is valid if it's 10 to 26, which also rules out a leading 0. Then I keep just the last two values."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count decodings with correct zero handling | Conditional Climbing-Stairs recurrence. Read digits with `charCodeAt(i) - 48` instead of `parseInt` on substrings. |
| L2 | 1,000,000 digits, mod a prime | Same loop, take `% mod` each step. No recursion, no arrays. |
| L3 | `*` stands for 1–9 | Multiply each term by the number of digit choices: `single(c)` for the last character, `pair(a, b)` for the last two. |

### The wildcard counts (L3)

```
single(c):  '*' → 9     '0' → 0     '1'..'9' → 1

pair(a, b):
  '*' '*'   → 15   (11–19 and 21–26)
  '*'  d    → 2 if d <= 6 (1d and 2d), else 1 (only 1d)
  '1' '*'   → 9    (11–19)
  '2' '*'   → 6    (21–26)
  other '*' → 0
  digits    → 1 if 10 <= ab <= 26, else 0

ways(i) = single(s[i-1]) * ways(i-1) + pair(s[i-2], s[i-1]) * ways(i-2)
```

Each value stays below `mod` (about 10^9), and `15 * mod + 9 * mod` is far below 2^53, so plain numbers stay exact. No `BigInt` needed.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function decode(s: string, mod: number): number {
  if (s.length === 0) return 0;
  let prev2 = 1;                         // ways(i-2), starting with the empty prefix
  let prev1 = s[0] === '0' ? 0 : 1;      // ways(i-1)
  for (let i = 2; i <= s.length; i++) {
    const one = s.charCodeAt(i - 1) - 48;
    const two = (s.charCodeAt(i - 2) - 48) * 10 + one;
    let cur = 0;
    if (one >= 1) cur += prev1;
    if (two >= 10 && two <= 26) cur += prev2;   // 10..26 also rules out "0x"
    if (mod > 0) cur %= mod;
    prev2 = prev1;
    prev1 = cur;
  }
  return prev1;
}

// L3 step
const cur = (singleWays(s[i]) * prev1 + pairWays(s[i - 1], s[i]) * prev2) % mod;
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `numDecodings` | O(n) | O(1) |
| `numDecodingsMod` | O(n) | O(1) |
| `numDecodingsWildcard` | O(n) | O(1) |

## Common mistakes

1. **Treating `"0"` as a letter.** A lone `0` decodes to nothing, so `ways` must not add `ways(i-1)` there.
2. **Accepting `"06"` as the pair 6.** Converting `"06"` with `Number` gives 6, which is in 1–26. Check the range `10..26` so the leading zero is rejected.
3. **Off-by-one at 26/27.** `"26"` is 2 ways, `"27"` is 1.
4. **Returning early on the first zero.** `"10"` is valid; only zeros that can't pair with a `1` or `2` before them make the answer 0.
5. **Recursion for long input.** A memoised recursion crashes on a million digits.
6. **L3: counting `*` as 0–9.** The star never stands for 0, so `"*"` is 9, not 10, and `"*0"` is 2.
7. **L3: forgetting `% mod` on each step**, so numbers grow past 2^53 and lose precision.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `12`, `226`, `11106` | The recurrence on standard inputs. |
| `0`, `06`, `10`, `100`, `30`, `2101` | All the zero cases (mistakes 1, 2, 4). |
| empty, single digit, `26` vs `27` | Base cases and the boundary (mistake 3). |
| rejects non-digits | `TypeError` for invalid input. |
| random strings vs brute force | Seeded comparison with plain recursion, using alphabets rich in `0`, `1`, `2` and `6`. |
| a million `1`s | The answer is a Fibonacci number mod p, computed independently; also a speed check (mistake 5). |
| `10` repeated, trailing `00` | Long inputs with forced pairs and with no valid decoding. |
| wildcard examples and `*0`, `*1`, `3*`, `0*` | Every row of the pair table (mistake 6). |
| random wildcards vs brute force | The reference replaces each `*` with 1–9 and decodes each result. |
| 500,000 stars | Linear time and modular arithmetic (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 116
npx vitest 116                  # watch mode
npx vitest run 116 -t "L2"      # one level
npm run test:solution -- 116
```

## Follow-up questions to expect

- **"Return all the decoded messages."** Backtracking: at each position try one digit, then two, and recurse. The output can be exponential in size (a string of `1`s), so mention that before you start, and stream results with a generator if the caller can consume them one at a time.
- **"The mapping changes, e.g. codes go up to 99."** Generalise `pair` (and maybe add `triple`) into "is this piece a valid code?", with a set lookup. The recurrence then looks back up to the longest code length. That is Word Break (119) in disguise.
- **"The string arrives as a stream of digits."** The two-variable form already works: each new digit updates `(prev2, prev1)` in O(1), so you can report the current count after every digit.
- **"Why is `ways(0) = 1` but the function returns 0 for `''`?"** In the recurrence, the empty prefix means "everything before this point decoded successfully", which is one way. The empty *input* is a separate question about the API: this README chose 0. Make that choice explicit with the interviewer.
- **"Is this a real problem?"** Any encoding without separators is ambiguous in this way. Real formats avoid it with prefix-free codes (Huffman coding, UTF-8), where no code is a prefix of another, so there's only one decoding. This problem shows why that property matters.
