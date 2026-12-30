# 136 · Partition Labels: Solution and analysis

## Why interviewers ask this

- **It's an interval problem wearing a string costume.** Each character defines an interval from its first to its last appearance. The pieces you want are exactly the groups of overlapping intervals. Spotting that is the whole question.
- **It rewards a two-pass habit.** Pass one gathers facts (last positions). Pass two makes decisions with those facts. Many greedy problems have this shape.
- **The stream follow-up checks whether you understand *why* the lookahead was needed,** and whether you can design a different data structure (a stack of pieces that merge) when it's taken away.
- **Real versions:** splitting a log or event stream into independent chunks that can be processed in parallel (no user ID appears in two chunks), and sharding a batch of jobs so no resource is touched by two shards.

**At SDE-2 level, they expect you to:** write the O(n) two-pass solution quickly, explain the interval view, avoid assuming a 26-letter alphabet unless told, and reason through the streaming version.

## The key idea

Record `last[c]`, the last index of each character. Then sweep left to right with the current piece's `start` and `end`:

- Every character you see forces the piece to reach at least `last[c]`, so `end = max(end, last[c])`.
- When `i === end`, nothing inside the piece appears later. Cut here.

```text
 s:     a b a b c b a c a | d e f e g d e | h i j h k l i j
 index: 0 1 2 3 4 5 6 7 8   9 ...
 last:  a→8 b→5 c→7 | d→14 e→15 f→11 g→13 | h→19 i→22 j→23 k→20 l→21

 i=0 'a' end=8 … i=8 end still 8 → cut, size 9
 i=9 'd' end=14, i=10 'e' end=15 … i=15 → cut, size 7
 i=16 … i=23 → cut, size 8
```

**Why it gives the most pieces:** each cut happens at the **earliest** position where a cut is legal. Cutting any earlier would split some character across two pieces. Cutting later wastes a piece. So greedy earliest cuts give the maximum number.

## How to recognise this pattern

- "Each item may appear in only one group" or "no element shared between parts".
- The constraint is about **first and last occurrences**, which turns each item into an interval.
- You're asked to maximise the number of contiguous pieces.

Other problems that use the same "extend the end to the furthest reach" idea:

- **Merge Intervals** (question 077): partition labels is merge intervals where each interval comes from a character.
- **Jump Game** (question 132): extend `reach` as far as anything inside the current range allows.
- **Max Chunks to Make Sorted**: cut when the max so far equals the index, the same "nothing inside needs to go further" test.

## Approaches

**1. Brute force, O(n²) or worse.** For each possible cut, check that no character on the left appears on the right. Or, for each position, call `lastIndexOf` to find how far it reaches. Both rescan the string.

```text
for each i: end = max(end, s.lastIndexOf(s[i]))   // lastIndexOf is O(n)
```

**2. Intervals then merge, O(n + k log k).** Build `[first, last]` for each of the `k` distinct characters, sort by `first`, merge overlapping intervals, return the lengths. Correct and a nice way to explain it, but it needs the sort.

**3. Last-index map plus one sweep, O(n).** Approach 2 without the sort: sweeping by index already visits intervals in order of their start.

For lowercase-only input, the map can be a 26-slot array. Say that in the interview, then ask whether the input really is lowercase only. This version uses a `Map` because L2 allows any character.

**How to talk through it:** "Each character spans from its first to its last appearance, so this is merging intervals. I store each character's last index, then sweep and keep the furthest end I'm forced to reach. When my index equals that end, nothing inside comes back later, so I cut."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Split the string | Last-index map, then one sweep with `start` and `end`. |
| L2 | O(n) with tens of thousands of distinct characters | Use a `Map`, not a 26-slot array, and never rescan the string. |
| L3 | One pass, no lookahead, input readable once | A stack of pieces. A returning character merges every piece from the one holding its first occurrence to the top. |

### The streaming version (L3)

Without lookahead you don't know `last[c]`. So assume every new character starts its own piece, and fix things up when you learn otherwise:

- **New character:** push a new piece of size 1, and remember its position as `first[c]`.
- **Seen before:** the piece holding `first[c]` and every piece after it must become one piece. Pop pieces off the stack while their start is after `first[c]`, add their sizes, and add them (plus 1 for the current character) to the piece that is now on top.

```text
 stream: a b c d a e
 a → [a]            b → [a][b]       c → [a][b][c]     d → [a][b][c][d]
 a again (first at 0) → pop d, c, b → [abcda]
 e → [abcda][e]     answer [5, 1]
```

Each piece is pushed once and popped at most once, so the total work is O(n). Memory is one entry per distinct character plus the stack of pieces. You never store the input itself.

The answer for the part seen so far is always "the current stack", with the caveat that pieces can still merge until the stream ends. That matches real streaming systems: you can emit a piece as final only when you know none of its characters will return (for example, when a key's session is known to be closed).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function partitionLabels(s: string): number[] {
  const last = new Map<string, number>();
  for (let i = 0; i < s.length; i++) last.set(s[i]!, i);
  const sizes: number[] = [];
  let start = 0, end = 0;
  for (let i = 0; i < s.length; i++) {
    end = Math.max(end, last.get(s[i]!)!);
    if (i === end) { sizes.push(end - start + 1); start = i + 1; }
  }
  return sizes;
}

// L3
const f = first.get(c);
if (f === undefined) { first.set(c, i); starts.push(i); sizes.push(1); }
else {
  let merged = 1;
  while (starts[starts.length - 1]! > f) { starts.pop(); merged += sizes.pop()!; }
  sizes[sizes.length - 1]! += merged;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `partitionLabels` | O(n) | O(k), where k is the number of distinct characters |
| `partitionLabelsStream` | O(n) amortised | O(k + number of pieces on the stack) |
| `lastIndexOf` brute force | O(n²) | O(1) |

## Common mistakes

1. **Cutting when `last[s[i]] === i`.** That only checks the current character. A character earlier in the piece may reach further. You need `i === end`, where `end` is the running maximum.
2. **Hard-coding 26 letters** (`charCodeAt(i) - 97`) when the input isn't promised to be lowercase. Ask first.
3. **Calling `lastIndexOf` or `indexOf` inside the loop.** It reads like O(n) but it's O(n²).
4. **Returning the pieces as strings when sizes were asked for,** or the other way round. Read the output format.
5. **In the stream version, merging only the top piece** instead of every piece back to the one containing the first occurrence.
6. **In the stream version, copying the iterable into an array or string first.** It passes the tests if you then read only the copy, but it stores the whole input, which is exactly what a stream is meant to avoid.
7. **Forgetting the empty string.** It should return `[]`, not `[0]`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour: three pieces, and one piece for the whole string. |
| all unique characters | The most pieces possible. |
| empty, single, all-equal | Edge cases (mistake 7). |
| characters outside a to z | Catches 26-letter arrays (mistake 2). |
| 400 random strings vs brute force | The brute force checks the definition directly: a cut is allowed when no character crosses it. |
| 20,000 distinct characters in 150,000 | A large alphabet. Every block shares a character with one 20,000 blocks later, so it's one big piece. |
| 50,000 two-character blocks | 50,003 pieces. `lastIndexOf` per position is O(n²) here. |
| 300,000 random lowercase characters | Throughput on a long string with a small alphabet. |
| random strings with a Greek alphabet | A non-ASCII alphabet against the reference. |
| generator and read-once iterable | L3 must not read the input twice. |
| merging several earlier pieces | Catches mistake 5. |
| invalid items | `RangeError` for `'bc'` and `''`. |
| 150,000-item streams | Big merges must be amortised O(n). |

## How to test

```bash
cd practice/dsa
npm test -- 136
npx vitest 136                  # watch mode
npx vitest run 136 -t "L2"      # one level
npm run test:solution -- 136
```

## Follow-up questions to expect

- **"Return the pieces as strings."** Slice with `s.slice(start, end + 1)` at each cut. Same complexity, plus output size.
- **"Characters can be multi-unit, like emoji."** Iterate with `for (const ch of s)` to get code points, and track positions in code points. For user-perceived characters (emoji with skin tones, flags), use `Intl.Segmenter`.
- **"Split a huge log file so that no user ID appears in two chunks, and the chunks can be processed in parallel."** The same algorithm with user IDs as the "characters". For files too large for memory, pass one can store only `lastLine[userId]`, which is O(distinct users). If even that is too big, partition by hash of user ID instead, which gives independence but not contiguity.
- **"You may use at most k pieces; make the largest piece as small as possible."** Cuts are only legal at the positions this algorithm finds. Choosing at most k - 1 of them to minimise the largest piece is a separate problem: binary search on the largest allowed size and check greedily, like Split Array Largest Sum (question 040).
- **"When can the stream version emit a piece as final?"** Only when you know none of its characters will appear again. With a known alphabet you can't know that until the stream ends, unless the producer sends "closed" markers for keys. Real stream processors use the same idea with watermarks and session timeouts.
