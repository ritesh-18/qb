# 126 · Interleaving String: Solution and analysis

## Why interviewers ask this

- **Greedy looks right and is wrong.** The tempting approach is "take from `s1` if it matches, otherwise from `s2`". When both strings start with the same character you have to guess, and a wrong guess only shows up much later. That forces you to search, and searching forces you to notice repeated states. It's a very direct test of "can you see that this is DP?"
- **The state is a small, clean idea.** You only need to know how many characters you've used from each string: `(i, j)`. The position in `s3` is `i + j`, so it isn't a third dimension. Spotting that is the main insight interviewers look for.
- **It's a grid-path problem in disguise.** Each state is a cell, each choice is a step down or right, and the question is whether a path exists from `(0, 0)` to `(m, n)`. That's the same shape as 121 (Unique Paths), which helps you reuse what you know.

**At SDE-2 level, they expect you to:** explain why greedy fails with an example, define the `(i, j)` state, write the table or memoised version, reduce it to one row, and handle the length check and empty strings.

## The key idea

`ok(i, j)` = can the first `i` characters of `s1` and the first `j` of `s2` be woven into the first `i + j` characters of `s3`?

```text
ok(0, 0) = true
ok(i, j) = (ok(i-1, j) and s1[i-1] == s3[i+j-1])     ← last character came from s1
        or (ok(i, j-1) and s2[j-1] == s3[i+j-1])     ← last character came from s2
```

Picture it as a grid. Moving down uses a character of `s1`, moving right uses one of `s2`. A move is allowed only if that character matches the next character of `s3`. The answer is whether a path reaches the bottom-right corner.

```text
s1 = "ab", s2 = "c", s3 = "acb"

          ""   c
    ""    T  → F       (s3[0]='a' ≠ 'c')
          ↓
    a     T  → T       (s3[1]='c' = 'c')
               ↓
    b     F    T       (s3[2]='b' = 'b')  ← answer true, mask "121"
```

**Why greedy fails:** take `s1 = "ab"`, `s2 = "ac"`, `s3 = "acab"`. Greedy "prefer `s1` when it matches" takes `a` from `s1`, then needs `c`: `s1` offers `b` and `s2` offers `a`, so it's stuck and answers `false`. The right answer is `true`: take `a, c` from `s2`, then `a, b` from `s1`. When both strings offer the same next character, only looking ahead can tell you which one to take.

## How to recognise this pattern

- Two sequences are consumed **in order**, and each step consumes from one of them. The state is "how far into each one".
- A third index is fully determined by the other two (`k = i + j`). Spotting that removes a dimension.
- Same pattern: **Edit Distance** (129), **LCS** (122), **Regular Expression Matching** and **Wildcard Matching** (pattern index x text index), **Scramble String** (harder, with substring states).

## Approaches

**1. Plain recursion.** At each step try `s1` and then `s2`. O(2^(m+n)) in the worst case, for example when both strings are all `'a'` and the last character doesn't match. The L2 test is built exactly like that.

**2. Memoised recursion on `(i, j)`.** Each state is solved once. O(m·n) time and space. Recursion depth can reach `m + n`, which is fine for 4000 but not for 200,000.

**3. Table, then one row (optimal).** Row `i` only reads row `i-1` (same `j`) and row `i` (`j-1`). A single array updated left to right holds both: before the update `dp[j]` is "from above", and `dp[j-1]` is already "from the left". O(m·n) time, O(n) space, no recursion.

**How to talk through it:** "Greedy breaks when both strings offer the same character. So I need to search, and the search state is just `(i, j)` because the position in `s3` is `i + j`. That's `(m+1)(n+1)` states, each with two transitions: O(m·n). Each row only needs the previous row, so one array is enough."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes/no | Length check, then the `(i, j)` DP. |
| L2 | 2000 x 2000 adversarial, 200,000 x 1, O(n) memory | One `Uint8Array` row, iterative. Initialise row 0 (only `s2`) and column 0 (only `s1`) inside the loop. |
| L3 | Smallest mask; count masks | Mask: a **suffix** table (`ok[i][j]` = "the rest can be finished"), then walk forwards preferring `'1'`. Count: the same recurrence with `+` instead of `or`, modulo `MOD`. |

### Why the mask needs a suffix table

To choose `'1'` at a step, it's not enough that `s1[i]` matches. The *rest* of the problem must still be solvable after taking it. A suffix table answers exactly that: `ok[i+1][j]`. With it, the greedy walk "take `'1'` if it matches and `ok[i+1][j]`, else `'2'`" is safe and gives the smallest mask. The same trick was used in 121 (min path) and 122 (LCS string).

### Why the count can be huge

When `s1` and `s2` are both all `'a'`, every one of the `C(m+n, m)` masks works. For two 1000-character strings that's around 10^600, so the count is reported modulo `MOD`. Note the count is of **masks**, not of distinct ways to "see" the strings; two different masks can describe the same visible result, and both count.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function isInterleave(s1: string, s2: string, s3: string): boolean {
  const m = s1.length, n = s2.length;
  if (m + n !== s3.length) return false;
  const dp = new Uint8Array(n + 1);
  dp[0] = 1;
  for (let j = 1; j <= n; j++) dp[j] = dp[j - 1]! && s2[j - 1] === s3[j - 1] ? 1 : 0;
  for (let i = 1; i <= m; i++) {
    const c1 = s1[i - 1];
    dp[0] = dp[0]! && c1 === s3[i - 1] ? 1 : 0;
    for (let j = 1; j <= n; j++) {
      const c3 = s3[i + j - 1];
      dp[j] = (dp[j]! && c1 === c3) || (dp[j - 1]! && s2[j - 1] === c3) ? 1 : 0;
    }
  }
  return dp[n] === 1;
}
```

`countInterleavings` is the same loop with `ways[j] = (c1 === c3 ? ways[j] : 0) + (s2[j-1] === c3 ? ways[j-1] : 0)`.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isInterleave` | O(m·n) | O(n) |
| `interleaveMask` | O(m·n) | O(m·n) bits (one byte each here) |
| `countInterleavings` | O(m·n) | O(n) |

You can swap the arguments so the row is sized by the shorter string, giving O(min(m, n)) memory.

## Common mistakes

1. **Greedy with no backtracking.** Wrong whenever both strings offer the same character.
2. **Skipping the length check.** Then `s3` with extra characters at the end can look valid.
3. **Using a 3-D state `(i, j, k)`.** `k` is always `i + j`. It's correct but wastes a dimension of memory.
4. **Forgetting column 0** in the rolling version: `dp[0]` must be updated each row (only `s1` used so far).
5. **Recursion for 200,000 characters.** The memoised recursion can be `m + n` frames deep, which overflows the stack in Node.
6. **Building the mask with forward greedy over a *prefix* table.** A prefix table tells you how you got here, not whether you can finish, so you can walk into a dead end.
7. **Counting with `||` semantics.** For the count, both branches add; don't stop after the first.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic true/false | The recurrence works. |
| empty strings | Row 0 and column 0 are initialised right (mistake 4). |
| length mismatch | Mistake 2. |
| order inside each string | `'bac'` must be rejected. |
| beats the "prefer s1" greedy | The counterexample above (mistake 1). |
| random vs brute force, with corrupted characters | Both true and false answers are checked. |
| 2000 + 2000 all-`'a'` false case | Plain recursion is exponential here; DP is instant. |
| 2000 + 2000 true case, arguments swapped | Speed, and symmetry. |
| 200,000 x 1 | Memory and no deep recursion (mistake 5). |
| wrong last character | The answer depends on the very last cell. |
| mask vs brute-force minimum, mask rebuilds `s3` | The suffix-table walk gives the smallest valid mask (mistake 6). |
| count vs brute force, `C(2000, 1000) mod p` | The count recurrence and the modulus (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 126
npx vitest 126                  # watch mode
npx vitest run 126 -t "L2"      # one level
npm run test:solution -- 126
```

## Follow-up questions to expect

- **"Three strings instead of two?"** The state becomes `(i, j, k)` and the fourth index is `i + j + k`. O(a·b·c) time, O(b·c) space with rolling.
- **"Can you do it with BFS instead?"** Yes. The states are grid cells, and you're asking about reachability. BFS from `(0, 0)` with a visited set is the same complexity and sometimes explores far fewer cells when most moves are blocked.
- **"Where does this show up in practice?"** Merging two ordered event logs and checking a combined log is consistent with both, verifying that a scheduler's output is a valid interleaving of two job queues, and checking concurrent histories in testing tools (linearizability checkers do a much harder version of this).
- **"What if characters in `s3` may be dropped (noise)?"** Then it's closer to LCS: add a third move that skips a character of `s3`, and ask for the path with the fewest skips.
- **"Why not a `Set` of reachable `(i, j)` pairs?"** That works and is easy to write, but string keys or pair objects are slow. A typed array indexed by `j` is much faster and uses a fraction of the memory.
