# 087 · Palindrome Partitioning: Solution and analysis

## Why interviewers ask this

- **It joins two topics in one question.** L1 is pure backtracking (list everything). L2 is dynamic programming (find the best). Interviewers like to see whether you notice the moment to switch: once the question becomes "the minimum", listing every answer is the wrong tool.
- **It tests precomputation.** Checking "is `s[i..j]` a palindrome?" over and over costs O(n) each time. Precomputing a table, or expanding around centres, turns it into O(1) and is the step that separates an O(n³) answer from an O(n²) one.
- **It has real cousins.** Splitting text into valid pieces is the same shape as word segmentation (splitting `"thecat"` into dictionary words for search engines and input methods), and the "cost to fix a substring" table in L3 is the same kind of interval DP used in diff and edit-distance tools.

**At SDE-2 level, they expect you to:** write L1 cleanly with backtracking, then move to the L2 DP without much prompting and get it to O(n²). L3 is a stretch goal: setting up `cost[i][j]` and a "parts used" dimension is what a strong candidate does.

## The key idea

**L1:** choose the first piece, recurse on the rest, undo the choice.

```
"aab"
 ├─ "a"  ─► "ab"
 │          ├─ "a" ─► "b" ─► ["a","a","b"]
 │          └─ "ab" ✗ not a palindrome
 ├─ "aa" ─► "b"  ─► ["aa","b"]
 └─ "aab" ✗
```

**L2:** let `cuts[i]` be the fewest cuts for the first `i` characters. Every palindrome `s[l..r]` gives a way to reach `r + 1` from `l`:

```
cuts[r+1] = min(cuts[r+1], cuts[l] + 1)        with cuts[0] = -1
```

`cuts[0] = -1` makes a prefix that is itself a palindrome cost `-1 + 1 = 0`. To visit every palindrome only once, expand around each centre (each character, and each gap between two characters) while the ends match. There are at most O(n²) palindromic substrings, so the total work is O(n²).

## How to recognise this pattern

- **"Return all ways to split / arrange / choose"** with a validity rule on each piece: backtracking.
- **"Return the minimum number of pieces / cuts"**: a prefix DP, `best[i]` over prefixes, where each transition is "the last piece".
- **"A property of every substring is needed many times"**: precompute a table `isPal[i][j]` or `cost[i][j]`.

Similar problems: Word Break and Word Break II (dictionary instead of palindrome), Longest Palindromic Substring (the centre expansion), Palindrome Partitioning III (LeetCode 1278, the L3 here), and Restore IP Addresses.

## Approaches

**1. Brute force for L1 and L2.** Try all `2^(n-1)` ways to cut, keep those where every piece is a palindrome. For L2, take the shortest. Exponential, fine only up to n ≈ 20.

**2. Backtracking with a palindrome table (L1).** Build `isPal[i][j]` in O(n²) from the rule `isPal[i][j] = s[i] == s[j] && (j - i < 2 || isPal[i+1][j-1])`, then backtrack. The work is proportional to the output, which can be `2^(n-1)` lists for `"aaaa…"`, so it can't be better than exponential.

```
go(start):
  if start == n: record copy of parts
  for end in start..n-1:
    if isPal[start][end]: parts.push(s[start..end]); go(end+1); parts.pop()
```

**3. O(n³) DP for L2.** `cuts[j] = min over i of cuts[i] + 1` for each palindrome `s[i..j-1]`, testing palindromes by scanning. Too slow for n = 2,000 (billions of steps).

**4. O(n²) DP for L2 (optimal).** Either use the `isPal` table (O(n²) memory) or expand around centres (O(n) memory, used in the reference).

**How to talk through it:** "L1 has to be exponential because the output is. For the minimum, I don't need every partition, only the best way to reach each prefix, so it's a DP over prefixes. The palindrome check is the bottleneck, so I'll precompute it, or expand around centres so I only touch real palindromes."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `partition` lists every split | Backtracking over the first piece, with an `isPal` table so each check is O(1). |
| L2 | `minCut` | Prefix DP with centre expansion. O(n²) time, O(n) memory. |
| L3 | `minChangesKPalindromes` | `cost[i][j]` interval table plus a DP over (parts used, prefix length). O(k·n²). |

### L3 in more detail

- `cost[i][j]` = changes to make `s[i..j]` a palindrome = `cost[i+1][j-1] + (s[i] != s[j] ? 1 : 0)`. Filled by increasing length.
- `dp[p][j]` = fewest changes to split the first `j` characters into `p` pieces. `dp[1][j] = cost[0][j-1]`, and `dp[p][j] = min over i of dp[p-1][i] + cost[i][j-1]`, with `i ≥ p - 1` so each earlier piece is non-empty.
- Only the previous row of `dp` is needed, so memory is O(n) on top of the O(n²) cost table.

## Solution

See [`solution/index.ts`](./solution/index.ts). The heart of L2:

```ts
export function minCut(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  const cuts = new Int32Array(n + 1);
  for (let i = 0; i <= n; i++) cuts[i] = i - 1;          // worst case: cut between every char
  for (let center = 0; center < n; center++) {
    for (const [startL, startR] of [[center, center], [center, center + 1]] as const) {
      let l = startL, r = startR;
      while (l >= 0 && r < n && s.charCodeAt(l) === s.charCodeAt(r)) {
        cuts[r + 1] = Math.min(cuts[r + 1]!, cuts[l]! + 1);  // s[l..r] is a palindrome
        l--; r++;
      }
    }
  }
  return cuts[n]!;
}
```

Why is it safe to read `cuts[l]` in this loop? `cuts[l]` is final once every palindrome ending at index `l - 1` has been processed. Each of those palindromes has its centre at or before `l - 1`, which is strictly before the current centre, and centres are processed left to right. So by the time we use `cuts[l]`, nothing can lower it any more.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `partition` | O(n · 2^n) in the worst case (output size) | O(n²) table + O(n) recursion |
| `minCut` | O(n²) | O(n) |
| `minChangesKPalindromes` | O(n² + k·n²) | O(n²) for `cost` |

## Common mistakes

1. **Pushing `parts` instead of a copy.** Every recorded partition then points at the same array, which ends up empty.
2. **Checking palindromes with `s.slice().split('').reverse()` inside the recursion.** It works, but it's O(n) per check and allocates strings. Say so and precompute.
3. **Greedy for L2:** taking the longest palindrome at the start doesn't give the fewest cuts in general. `ababbbabbaba` is a good counter-check.
4. **Off-by-one in `cuts`:** forgetting `cuts[0] = -1`, which makes whole-string palindromes cost 1.
5. **Filling `isPal` in the wrong order.** `isPal[i][j]` needs `isPal[i+1][j-1]`, so `i` must go from high to low (or fill by increasing length).
6. **In L3, allowing empty pieces** by starting `i` at 0 for every `p`. Then "exactly k" silently becomes "at most k".
7. **Not validating `k`** in L3. `k > n` has no answer, and the DP would return `Infinity`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `"aab"` and `"aaa"` exact order | Fixes the output order, so learners practise the standard backtracking loop. |
| single char and empty string | Base cases (`[[]]` for empty). |
| `2^(n-1)` partitions for `"aaaaaaaaaa"` | Every cut is valid. Catches missing results and mistake 1. |
| random strings vs brute force (L1) | Compares sorted results with the bitmask enumeration in the test file. |
| small `minCut` cases | Base behaviour and mistake 4. |
| random strings vs brute force (L2) | Proves the DP equals the true minimum. |
| n = 2,000 performance | `"a"*2000` (0 cuts), `"ab"*1000` (1 cut), no palindromes (1,999 cuts), and a random string. Only O(n²) is fast enough. |
| `ababbbabbaba` | Mistake 3. |
| L3 classic cases, k = 1, invalid k, random vs brute force | Checks the cost table, the "exactly k" rule and the error handling. |

## How to test

```bash
cd practice/dsa
npm test -- 087
npx vitest 087                  # watch mode
npx vitest run 087 -t "L2"      # one level
npm run test:solution -- 087
```

## Follow-up questions to expect

- **"Can you do L2 in less than O(n²)?"** With Manacher's algorithm you can find all maximal palindromes in O(n), but the number of palindromic substrings can still be O(n²) (think `"aaaa…"`). There are research algorithms around O(n log n) using palindromic series in an eertree (palindromic tree). In an interview, O(n²) is the expected answer; mentioning Manacher shows depth.
- **"Return one optimal partition, not just the count."** Store `parent[r+1] = l` whenever `cuts[r+1]` improves. Walk back from `n` to `0` to recover the pieces. Same complexity.
- **"Pieces must be palindromes from a dictionary"** or **"pieces must be dictionary words"**: replace `isPal` with a dictionary lookup. Put the dictionary in a trie or a hash set, and limit the piece length to the longest word. This is Word Break.
- **"The string is 10 million characters."** The O(n²) DP is now too slow. Use Manacher to get the longest palindrome at each centre, and note that the answer is still hard to get below O(n²) in general. If the product only needs "is the cut count small?", a BFS over prefixes that stops early helps.
- **"How much memory does L1 use for n = 30?"** Up to `2^29` partitions, about half a billion arrays. You'd return an iterator (a generator function) instead of an array, so the caller can stop early.
