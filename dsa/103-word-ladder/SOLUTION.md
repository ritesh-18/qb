# 103 · Word Ladder: Solution and analysis

## Why interviewers ask this

- **The graph is hidden.** Nobody hands you nodes and edges. You have to see that words are nodes, "differs by one letter" is an edge, and "shortest chain" means BFS. Spotting an implicit graph is a skill interviewers test on purpose.
- **Building the edges is the real problem.** A naive solution compares every pair of words, which is O(N² · L). The interview is mostly about finding neighbours faster, and about the trade-off between the "try every letter" and "wildcard pattern" methods.
- **The follow-up is genuinely hard.** Returning *all* shortest ladders (Word Ladder II) needs BFS for distances, then a backtracking walk. A plain DFS over all paths blows up. It's a common hard question at Amazon and Google.
- **Real-world link:** the same shape appears in spell-checkers ("did you mean"), DNA mutation problems (Minimum Genetic Mutation), and state-space searches like solving a lock puzzle or a sliding puzzle, where each state has a few neighbours you compute on the fly.

**At SDE-2 level, they expect you to:** recognise BFS in the first two minutes, code L1 with the pattern or letter-swap trick in about 20 minutes, explain why BFS (and not DFS) gives the shortest path, and describe the L3 approach clearly, even if the code takes the rest of the interview.

## The key idea

Every word is a node. Two words are joined if they differ in one letter. BFS from `beginWord` explores words in order of distance, so the first time it reaches `endWord`, that distance is the shortest.

To find neighbours without comparing every pair, put each word into **buckets** by wildcard pattern:

```
 hot ─► *ot  h*t  ho*
 dot ─► *ot  d*t  do*
 lot ─► *ot  l*t  lo*

 bucket "*ot" = [hot, dot, lot]   ◄── all three are neighbours of each other
```

Then BFS:

```
 depth 1: hit
 depth 2: hot                (via h*t)
 depth 3: dot, lot           (via *ot)
 depth 4: dog, log           (via do*, lo*)
 depth 5: cog  ◄── found, answer 5
```

One more trick: once you've expanded a bucket, delete it. Every word in it has been seen, so scanning it again from another word only wastes time. Without this, a bucket of size k is scanned k times, which is O(k²) for big buckets.

## How to recognise this pattern

- "Minimum number of steps / moves / transformations" from one state to another.
- Each step is a small, uniform change (one letter, one digit on a lock, one tile move).
- The states aren't given as a graph, but you can compute any state's neighbours.

All of these point to **BFS over an implicit graph**. Related problems: Open the Lock, Minimum Genetic Mutation, Sliding Puzzle, Shortest Path in a Binary Matrix, Rotting Oranges.

## Approaches

**1. Brute force: pairwise neighbours, then BFS.** Compare all pairs to build an adjacency list: O(N² · L) where N is the number of words and L the word length. For N = 50,000 that's over a billion comparisons.

**2. Better: try every letter.** For each word you pop, for each position, try the 25 other letters and check the dictionary `Set`. O(N · L · 26 · L), since building each candidate string costs O(L). Great when the alphabet is small and N is large.

**3. Optimal in practice: wildcard buckets.** Build the buckets once in O(N · L²), then BFS scans each bucket once. O(N · L²) total. It doesn't depend on the alphabet size, which matters if words can contain any Unicode letter.

**4. Bonus: bidirectional BFS.** Search from both ends at once and always expand the smaller frontier. The two searches meet in the middle, which can cut the explored area from b^d to roughly 2 · b^(d/2), where b is the number of neighbours per word and d the distance. Mention it, and write it only if asked.

**How to talk through it in an interview:** "Words are nodes, one-letter differences are edges, and I want the fewest steps, so BFS. The cost is finding neighbours. Pairwise comparison is O(N²·L). Instead I'll generate candidates per position, either 26 letters or a wildcard pattern, which makes it O(N·L²). If they want more speed, bidirectional BFS from both ends."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Shortest ladder length | BFS level by level. Return `steps + 1` the moment `endWord` is discovered. |
| L2 | 50,000-word dictionary | Wildcard buckets, deleted after use. Filter out other lengths first. |
| L3 | All shortest ladders | BFS that records **every** shortest-distance parent, then backtrack from `endWord`. |

### Why record parents instead of running DFS for L3?

A DFS that explores every path can take exponential time, even when the number of shortest ladders is small. BFS first finds each word's distance and keeps only edges that go from depth d to depth d + 1. That "shortest-path DAG" (a directed graph with no cycles) contains exactly the shortest ladders and nothing else, so the backtracking walk never wastes a step.

The detail that trips people: a word can be reached at the same depth from **several** parents. When you see `v` again at depth `d + 1`, add the new parent. Don't skip it just because `v` is already seen. Do skip it if `v` was seen at a smaller depth.

Stop BFS after the layer where `endWord` appears. Deeper layers can't be on a shortest ladder.

### Why walk backwards from `endWord`?

From `endWord`, every parent pointer leads towards `beginWord`, so every branch of the walk produces a valid ladder. Walking forwards from `beginWord` would explore branches that never reach `endWord`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function ladderLength(beginWord: string, endWord: string, wordList: string[]): number {
  if (beginWord === endWord) return 1;
  const dict = usableWords(beginWord, endWord, wordList);   // same-length set + beginWord, or null
  if (!dict) return 0;
  const len = beginWord.length;
  const buckets = buildBuckets(dict, len);                  // "*ot" -> [hot, dot, lot]
  const seen = new Set<string>([beginWord]);
  let frontier = [beginWord];
  for (let steps = 1; frontier.length; steps++) {
    const next: string[] = [];
    for (const w of frontier) {
      for (let i = 0; i < len; i++) {
        const p = w.slice(0, i) + '*' + w.slice(i + 1);
        const list = buckets.get(p);
        if (!list) continue;
        for (const v of list) {
          if (v === endWord) return steps + 1;
          if (!seen.has(v)) { seen.add(v); next.push(v); }
        }
        buckets.delete(p);                                  // never scan this bucket again
      }
    }
    frontier = next;
  }
  return 0;
}
```

L3's BFS stores `depth` and `parents` maps:

```ts
const dv = depth.get(v);
if (dv === undefined) { depth.set(v, d + 1); parents.set(v, [w]); next.push(v); if (v === endWord) found = true; }
else if (dv === d + 1) parents.get(v)!.push(w);            // another shortest way in
```

Then a recursive walk from `endWord` back to `beginWord` builds each ladder, and the result is sorted.

## Complexity

Let N be the number of words of the right length and L the word length.

| Function | Time | Space |
| --- | --- | --- |
| `ladderLength` | O(N · L²) to build buckets and BFS | O(N · L²) for the buckets |
| `findLadders` | O(N · L²) for BFS, plus O(P · d) to output P ladders of length d | O(N · L² + P · d) |

The number of shortest ladders P can be exponential in the worst case (think of a grid of words with many equal routes), so no algorithm can be polynomial in the output for L3. That's a good point to raise.

## Common mistakes

1. **Using DFS for the shortest path.** DFS finds *a* path, not the shortest. To get the shortest you'd have to explore all paths.
2. **Marking words as seen when popped instead of when pushed.** The same word gets queued many times, and the queue can grow very large.
3. **Off-by-one in the answer.** The answer counts words, not steps. `hit → hot` is 2.
4. **Forgetting that `beginWord` need not be in the list**, or that `endWord` must be.
5. **In L3, marking a word as seen as soon as it's discovered**, which drops its other parents at the same depth and loses ladders.
6. **In L3, continuing BFS after finding `endWord`'s layer**, or recording parents from the same or a deeper layer, which adds non-shortest ladders.
7. **Pairwise neighbour comparison.** Fine for 100 words, far too slow for 50,000.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour. |
| end word missing | The `0` rule (mistake 4). |
| no path, single step | Disconnected words; counting words not steps (mistake 3). |
| begin equals end, mismatched lengths, duplicates | Edge rules from the README. |
| 300 random dictionaries vs pairwise brute force | Catches BFS bugs on many shapes. |
| 50,000 six-letter words | Speed: pairwise comparison would take seconds (mistake 7). |
| forced chain of 200 steps | A very deep BFS with one path; checks the count is exact. |
| 20,000 words of other lengths | Filtering by length first. |
| 30 dictionaries of 150 words vs brute force | Medium-size cross-check. |
| L3 classic, no ladder, single step, diamond | Parent lists with more than one parent (mistake 5). |
| 150 random dictionaries vs brute-force path enumeration | L3 returns exactly the set of shortest ladders, sorted. |

## How to test

```bash
cd practice/dsa
npm test -- 103
npx vitest 103                  # watch mode
npx vitest run 103 -t "L2"      # one level
npm run test:solution -- 103
```

## Follow-up questions to expect

- **"Make it faster."** Bidirectional BFS: expand from both ends, always the smaller frontier, and stop when they meet. It usually explores far fewer words. Also precompute buckets once if you'll answer many queries on the same dictionary.
- **"Answer many (begin, end) queries on the same dictionary."** Build the buckets (or an explicit adjacency list) once. For very many queries on a small dictionary, precompute connected components so impossible queries return `0` instantly.
- **"Steps have different costs"** (for example changing a vowel costs 2). BFS no longer works. Use Dijkstra's algorithm (question 104) with the same neighbour generation.
- **"The dictionary is 10 million words."** Bucket maps then use a lot of memory (N · L entries). Use the letter-swap method with a compact dictionary such as a trie or a Bloom filter in front of a `Set`, and bidirectional BFS to keep frontiers small.
- **"Why sort the L3 output?"** Different correct solutions find ladders in different orders. Sorting makes the output deterministic, which is also what you'd want in an API or a test.
