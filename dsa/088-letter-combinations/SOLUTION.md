# 088 · Letter Combinations of a Phone Number: Solution and analysis

## Why interviewers ask this

- **It's the cleanest introduction to backtracking.** There is no validity check and no pruning in L1: you build a string one character at a time and record it when it's full. That makes it a warm-up question, and interviewers use it to see whether your recursion is tidy: one buffer, push, recurse, pop.
- **The follow-ups test real understanding.** L2 asks you to stop generating and start counting, which is the "mixed-radix number" idea behind pagination of huge result sets, and behind shard numbering. L3 asks you to combine the search with a dictionary, which is how T9 predictive text on old Nokia phones worked, and how vanity phone numbers like `1-800-FLOWERS` are checked.
- **It's a good complexity discussion.** The output has up to `4^n` strings of length `n`, so no algorithm can beat `O(n · 4^n)` for L1. Saying "this is output-bound" is the expected answer.

**At SDE-2 level, they expect you to:** finish L1 in under 10 minutes, state the complexity, and handle the empty input and invalid digits. L2 and L3 are where you show you can avoid generating an exponential list when the question doesn't need it.

## The key idea

**L1:** the combinations are the leaves of a tree. Depth `i` chooses a letter for digit `i`.

```
digits = "23"
              ""
      ┌───────┼───────┐
      a       b       c        digit '2'
    ┌─┼─┐   ┌─┼─┐   ┌─┼─┐
    d e f   d e f   d e f      digit '3'
   ad ae af bd ...      cf     leaves, in order
```

**L2:** the leaves in that order are numbered like a **mixed-radix number**. Each digit position has its own base (3 or 4). Index `k` in base `[3, 3]` for `"23"`: `k = 5` is `1·3 + 2`, so the letters are `abc[1]`, `def[2]` = `"bf"`. Convert `k` from the right: take `k mod base` for the last position, divide, repeat.

**L3:** most of the `4^n` combinations are not words. Walk the combination tree and a trie of the dictionary together. When the current prefix isn't in the trie, skip that whole subtree.

## How to recognise this pattern

- **"Return all combinations / strings / choices"** where each position chooses from a small fixed set: a cartesian product, written as backtracking.
- **"Return the k-th one"** or **"how many"**: don't generate. Count the size of each subtree and skip whole subtrees, or convert `k` to a mixed-radix number.
- **"Which of these real words / valid items match"**: prune with a trie or a hash set of prefixes.

Similar problems: Generate Parentheses, Permutation Sequence (k-th permutation, uses factorial counting), Word Search II (trie pruning, question 142), and Letter Case Permutation.

## Approaches

**L1.**
- *Iterative product:* start with `['']`, and for each digit replace every string with three or four longer strings. Easy, but it builds every intermediate list.
- *Backtracking (reference):* one character buffer, push, recurse, pop. Same `O(n · 4^n)` time, but only `O(n)` extra memory apart from the output.

**L2.**
- *Brute force:* generate the L1 list and index it. Impossible for 25 digits (`10^15` strings).
- *Mixed radix (optimal):* `O(n)` per query.

```
for i from n-1 down to 0:
  base = letters[i].length
  out[i] = letters[i][k mod base]
  k = floor(k / base)
```

**L3.**
- *Brute force:* generate all combinations and look each up in a `Set` of words. `O(n · 4^n)`: about 200 million character operations for 12 digits.
- *Trie walk (reference):* build a trie from the words of length `n`, then DFS over keypad letters only along existing trie edges. The work is bounded by the size of the trie.
- *Encode each word:* convert each dictionary word to its digit string and compare. `O(total characters in the dictionary)` per query. For one query this is the simplest optimal answer. For many queries against the same dictionary, build a `Map<digitString, words[]>` once and answer each query in `O(1)` plus output.

**How to talk through it:** "L1 is output-bound, so backtracking is optimal. For the k-th element I treat the index as a mixed-radix number. For dictionary words, generating combinations wastes almost all its work, so I flip it around: either encode the dictionary, or walk a trie so dead prefixes are cut early. If this were a real phone, I'd precompute the digits-to-words map once."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `letterCombinations` | Backtracking with one shared buffer, validated input, `[]` for empty. |
| L2 | `countLetterCombinations`, `letterCombinationAt` | Count is a product. k-th is a mixed-radix conversion from the right. |
| L3 | `validWords` | Trie of words of length `n`. DFS of letters and trie together. The output comes out sorted and unique for free. |

### Why is the L3 output already sorted and unique?

The DFS tries letters in alphabetical order at each depth, so leaves are reached in sorted order. Each trie leaf stores one word, even if the dictionary listed it twice, so there are no duplicates. Pointing this out saves an `O(m log m)` sort.

### Why validate input instead of skipping bad digits?

`'1'` and `'0'` have no letters. Skipping them silently would return results for a different number, which is a bug that's hard to spot in production. Throwing a `RangeError` makes the mistake obvious to the caller.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function letterCombinationAt(digits: string, k: number): string {
  const groups = lettersFor(digits);                 // throws RangeError on bad digits
  const total = countLetterCombinations(digits);
  if (!Number.isInteger(k) || k < 0 || k >= total) throw new RangeError(`k must be in [0, ${total})`);
  const out = new Array<string>(groups.length);
  for (let i = groups.length - 1; i >= 0; i--) {     // last digit changes fastest
    const g = groups[i]!;
    out[i] = g[k % g.length]!;
    k = Math.floor(k / g.length);
  }
  return out.join('');
}

// L3: walk the keypad letters and the trie together
const go = (node: TrieNode, i: number): void => {
  if (i === groups.length) { if (node.word !== null) found.push(node.word); return; }
  for (const ch of groups[i]!) {
    const next = node.children.get(ch);
    if (next) go(next, i + 1);                        // no child = prune this subtree
  }
};
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `letterCombinations` | O(n · 4^n) | O(n) besides the output |
| `countLetterCombinations` | O(n) | O(1) |
| `letterCombinationAt` | O(n) | O(n) |
| `validWords` | O(D) to build the trie, then O(nodes visited) ≤ O(D) | O(D) |

`n` is the number of digits and `D` is the total number of characters in the dictionary words of length `n`.

## Common mistakes

1. **Returning `['']` for empty input.** The problem (and the tests) expect `[]`.
2. **Building strings with `+` inside the recursion and also pushing to a buffer**, which mixes two styles and often records the wrong string.
3. **Counting with floating point beyond `2^53`.** Here `4^25` is safely below `2^53`, but for 27 or more digits of `7` and `9` you need `BigInt`. Say this when asked about larger inputs.
4. **Converting `k` from the left** (most significant digit first) without computing the remaining product. Going from the right with `mod` and `divide` avoids that.
5. **Not validating `k`.** Negative or fractional `k` silently returns garbage.
6. **In L3, generating every combination and checking a set.** Correct, but 16 million strings for 12 digits.
7. **Sorting a trie output that is already sorted**, or forgetting duplicates in the dictionary when not using a trie.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic `"23"` | Exact output and order. |
| empty and single digit | Mistake 1 and the simplest case. |
| invalid characters | `0`, `1` and letters must throw a `RangeError`. |
| repeated digits | `"22"` can produce `aa`; there's no "no repeats" rule. |
| random inputs vs brute force | Compares with a cartesian product in the test file. |
| counts, including `4^25` | The product rule and the empty case. |
| k-th vs L1 for every k | Proves the mixed-radix order equals the L1 order. |
| 25 digits | First, last and nearby indices, plus 50,000 queries. Listing is impossible here. |
| invalid `k` | Mistake 5. |
| `4663` words and the dedupe test | Sorted, unique, wrong lengths and characters ignored. |
| random dictionaries vs brute force | Compares with "encode every word" in the test file. |
| 12 digits, 5,000 words | Listing 16.7 million combinations is too slow (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 088
npx vitest 088                  # watch mode
npx vitest run 088 -t "L2"      # one level
npm run test:solution -- 088
```

## Follow-up questions to expect

- **"Return the combinations lazily."** Write a generator function (`function*`) that yields each string as it's built. The caller can stop early, and memory stays `O(n)`. This matters for APIs that paginate a huge result.
- **"Users type a number and want suggestions as they type."** That's T9. Build a trie keyed by digits, where each node holds the words whose prefix encodes to that digit prefix, ranked by frequency. Each keypress moves one node down. Store the top few suggestions at each node so you don't search the subtree on every key.
- **"Find vanity numbers: split a 10-digit phone number into one or more dictionary words."** Combine this with Word Break: `dp[i]` is true if the first `i` digits can be split into encoded words. Use the digits-to-words map for each piece.
- **"What if the digit count grows to 40?"** The count no longer fits in a `number` exactly. Use `BigInt` for both `count` and `k` in L2. L1 is impossible at that size anyway.
- **"How would you shard generating all combinations across 8 machines?"** Split the index range `[0, count)` into 8 parts. Each machine starts at `letterCombinationAt(digits, start)` and increments like an odometer. That's the practical use of L2.
