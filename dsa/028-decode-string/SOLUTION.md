# 028 · Decode String: Solution and analysis

## Why interviewers ask this

- **It's a small parser.** You must handle multi-digit numbers, nesting and plain text in one scan. That's exactly the work of reading a config format, a template language or a compressed payload.
- **It tests how you manage state across nesting levels.** When you enter a `[`, you must save "what I had before" and "how many times to repeat", and restore both at `]`. A stack of frames is the clean answer. Recursion works too, and comparing the two is a good discussion.
- **The follow-ups test whether you think about size.** `1000[1000[1000[a]]]` decodes to a billion characters. "Can you answer without building it?" is about knowing when not to materialise data, which matters in real systems (streaming, lazy evaluation, compression formats like LZ77 that work the same way).

**At SDE-2 level, they expect you to:** write L1 correctly first time, including multi-digit counts, explain the stack frames, and solve the length and k-th character questions with the "repeat means modulo" insight (LeetCode 880, Decoded String at Index, is the classic follow-up).

## The key idea

Scan left to right with a **current buffer** and a **current number**.

- Digit: `num = num * 10 + digit`.
- `[`: push a frame `{ before: current buffer, times: num }`. Start a fresh buffer. Reset `num`.
- `]`: pop the frame. The new current buffer is `before + current.repeat(times)`.
- Letter: append to the current buffer.

```
 s = 3[a2[c]]
 '3'   num=3
 '['   push {before:'', times:3}     current=''
 'a'   current='a'
 '2'   num=2
 '['   push {before:'a', times:2}    current=''
 'c'   current='c'
 ']'   pop → current = 'a' + 'c'×2 = 'acc'
 ']'   pop → current = ''  + 'acc'×3 = 'accaccacc'
```

For the **length**, run exactly the same scan with numbers instead of strings: a letter adds 1, and `]` computes `before + times * len`.

## How to recognise this pattern

- Nested structure with an action at the closing bracket.
- "Expand", "decompress", "flatten", "evaluate".
- Something needs to be saved when you go one level deeper and restored when you come back.

Other problems: 224 Basic Calculator (save the sum and sign at `(`), 726 Number of Atoms, 1190 Reverse Substrings Between Each Pair of Parentheses, 880 Decoded String at Index, and 341 Flatten Nested List Iterator.

## Approaches

**1. Brute force: expand the innermost group repeatedly.** Find a group with no brackets inside, like `2[c]`, replace it with its expansion, and repeat. Each replacement copies the whole string, so it's O(groups × output). Simple and fine as a test reference, which is how the tests use it.

**2. Recursion.** `decode(i)` reads until `]` or the end, and calls itself on `[`. It's clean and easy to explain. The risk is very deep nesting overflowing the call stack, so mention it.

**3. Optimal: an explicit stack of frames.** O(|s| + output) time. The reference collects pieces in an array and joins once per group, instead of using `+=` on a growing string.

**For L2 and L3, don't build the output at all.** Length is O(|s|). For the k-th character, build a small tree of groups with their lengths (O(|s|)), then walk down from the root, using `k % groupLength` whenever you enter a repeated group.

**How to talk through it:** "The structure is nested, and at each `]` I need what I had before the matching `[`. That's a stack of frames. For the length, I do the same thing with numbers. For the k-th character, a repeated group is just copies, so I reduce `k` modulo the group's length and walk down."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Decoding | Stack of `{ before, times }` frames. Accumulate multi-digit numbers. |
| L2 | Length without building, 1M-char output | The same scan with numbers. Collect string pieces in arrays and join once per group. |
| L3 | k-th character without building | Parse into a tree of groups with lengths. Walk down, using `k %= group.length` in repeats. |

### Why `charAtDecoded` works

```
 '2[ab3[c]]'   root: [ repeat 2 × G ]          length 10
               G:    [ 'ab', repeat 3 × H ]    length 5
               H:    [ 'c' ]                   length 1
 k = 8
 root: part 0 covers 0..9 → enter G, k = 8 % 5 = 3
 G:    'ab' covers 0..1, k = 3 - 2 = 1 → repeat part covers 0..2 → enter H, k = 1 % 1 = 0
 H:    'c'[0] = 'c'
```

The walk visits at most one part list per nesting level, so it's O(|s|) per query after an O(|s|) parse. For many queries on the same string, parse once and reuse the tree.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function decodeString(s: string): string {
  const stack: Array<{ before: string[]; times: number }> = [];
  let current: string[] = [];
  let num = 0;
  for (const ch of s) {
    if (isDigit(ch)) num = num * 10 + Number(ch);
    else if (ch === '[') { stack.push({ before: current, times: num }); current = []; num = 0; }
    else if (ch === ']') {
      const { before, times } = stack.pop()!;
      before.push(current.join('').repeat(times));
      current = before;
    } else current.push(ch);
  }
  return current.join('');
}

export function decodedLength(s: string): number {
  // same scan: a letter adds 1, ']' sets len = before + times * len
}

// k-th character: walk down the parsed tree
for (;;) {
  let i = 0;
  while (k >= group.partLens[i]!) k -= group.partLens[i++]!;
  const part = group.parts[i]!;
  if ('text' in part) return part.text[k]!;
  group = part.group;
  k %= group.length;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `decodeString` | O(\|s\| + output length) | O(output length) |
| `decodedLength` | O(\|s\|) | O(nesting depth) |
| `charAtDecoded` | O(\|s\|) for the parse and the walk | O(\|s\|) for the tree |

## Common mistakes

1. **Reading only one digit for the count.** `10[a]` becomes `0[a]` after the `1` is lost, or `1` followed by a letter `0`.
2. **Forgetting to reset `num` after `[`**, so the next group's count is `num * 10 + digit` of the old number.
3. **Saving only the count on the stack**, not the text built before the `[`. `2[abc]3[cd]ef` then loses `abc...` when the second group closes.
4. **Building the string with `+=` inside the repeat**, or rebuilding the whole output at every `]`. It still passes small tests but wastes a lot of time on big outputs.
5. **Trying to decode before answering L2 or L3.** A decoded length of 10^15 doesn't fit in memory.
6. **In L3, forgetting that `k` must be reduced modulo the group length**, or reducing it by the total length of the repeat instead of one copy.
7. **Not validating `k`** in L3, which turns an out-of-range request into an `undefined` return.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard examples | The README cases, including nesting and trailing text (mistake 3). |
| plain text, empty input, empty groups | Edge cases. |
| multi-digit counts | Mistakes 1 and 2. |
| 300 random strings vs the regex brute force | An independent reference for decoding. |
| `decodedLength` small cases and random agreement | The numeric scan matches the real length. |
| length 10^15 | You can't build it (mistake 5). Also checks the arithmetic stays exact. |
| 1,048,576-character decode | `decodeString` must be efficient (mistake 4). |
| every character of a small string | `charAtDecoded` across literal and repeated parts. |
| `RangeError` cases | Mistake 7, including non-integer `k`. |
| random positions vs `decodeString` | Mistake 6 shows up quickly on random nesting. |
| positions in a length-2×10^15 string | The real point of L3: no building, exact modulo arithmetic. |

## How to test

```bash
cd practice/dsa
npm test -- 028
npx vitest 028                  # watch mode
npx vitest run 028 -t "L2"      # one level
npm run test:solution -- 028
```

## Follow-up questions to expect

- **"Write the encoder: find the shortest encoding."** LeetCode 471. It's interval dynamic programming: for each substring, try splitting it into two parts, and try expressing it as `k[pattern]` where the pattern is its smallest repeating unit (found with the `(t + t).indexOf(t, 1)` trick). O(n³) or so, fine for short strings.
- **"Validate the input instead of assuming it's well-formed."** Check that `[` follows a number, that numbers only precede `[`, that brackets balance, and that `k` is positive. Throw a `SyntaxError` with a position, like question 021's L2.
- **"Stream the output instead of returning a string."** Use a generator that yields characters or chunks. Keep the tree from L3 and walk it lazily. This is how decompressors stream data without holding the full output.
- **"Many `charAt` queries on the same string."** Parse once, and in each group store prefix sums of part lengths so you can binary search for the part instead of scanning. Then each query is O(depth × log parts).
- **"What breaks in production with this format?"** A tiny input can expand to gigabytes (a "zip bomb"). Compute `decodedLength` first and reject anything over a limit before decoding. This is a real defence used for compressed HTTP bodies and archive files.
