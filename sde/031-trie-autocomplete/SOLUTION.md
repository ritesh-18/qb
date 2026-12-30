# 031 · Autocomplete with a trie: Solution and analysis

## Why interviewers ask this

- **"Design typeahead" is one of the most common system design questions**, and the data structure underneath is a trie. Writing one shows you understand the core of the system design answer, not just the boxes.
- **It grows naturally from easy to hard.** L1 is a standard data structure question. L2 adds ranking. L3 adds memory efficiency (radix trees, as used in Linux's routing table and Redis's `rax` structure for streams) and typo tolerance (edit distance), which is where most candidates get stuck.
- **It tests tree manipulation with string edges**: splitting an edge on insert and merging nodes on delete are easy to get subtly wrong.

**At SDE-2 level, they expect you to:** write L1 and L2 in about 25 minutes, explain how you'd make top-k fast for millions of words, and reason through radix compression and fuzzy matching even if you don't finish every edge case.

## The key idea

A trie stores words along paths from the root, so all words with the same prefix share the path for that prefix. Finding completions is: walk down the prefix, then collect every word below that point.

A plain trie has one node per character, which wastes memory on long chains with no branches. A **radix tree** puts whole strings on edges and only creates a node where paths branch or a word ends:

```
 plain trie for romane, romanus, romulus:      radix tree:
 r─o─m─a─n─e                                    rom
     │   └─u─s                                   ├─an
     └─u─l─u─s                                   │  ├─e
                                                 │  └─us
                                                 └─ulus
 12 nodes (one per character)                   5 nodes
```

**Inserting into a radix tree** walks down the edges. If the word leaves an edge part-way, split that edge at the point where they differ:

```
 edge "team", insert "test":   common prefix "te"
 before:  root ─team→ •
 after:   root ─te→ • ─am→ •
                    └─st→ •
```

**Deleting** unmarks the word, removes the node if it's now an empty leaf, and merges a non-word node that's left with one child into that child. That keeps the tree as compact as if the deleted word had never been inserted.

### Fuzzy prefix with an edit-distance row

Generating every typo of a prefix (all deletions, insertions and substitutions) and looking each one up works, but costs `O(alphabet × length)` lookups. The better way walks the tree once and keeps one row of the classic edit-distance table for the path so far:

```
 prefix = "aple"            ""  a  p  l  e
 path ""                     0  1  2  3  4
 path "m"                    1  1  2  3  4
 path "ma"                   2  1  2  3  4
 path "map"                  3  2  1  2  3
 path "mapl"                 4  3  2  1  2
 path "maple"                5  4  3  2  1   ← last cell 1: "maple" is within 1 edit of "aple"
```

Each step computes a new row from the previous one in O(length of prefix). The last cell is the distance between the path and the whole prefix. A word matches if the last cell was ≤ 1 at **any** point along its path (because we compare the prefix with *some* prefix of the word). Once **every** cell in the row is above 1, no longer path can come back down, so the branch is cut. If a match was already found on the way down, every word below matches with that distance.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | insert, has, startsWith | Children in a `Map` keyed by first character. An `end` flag separates words from prefixes. Sort collected words at the end. |
| L2 | frequency, top-k | `freq` on word nodes. Collect matches, sort by `(freq desc, word asc)`, slice k. |
| L3 | delete, radix nodes, fuzzy | String labels on edges with split on insert and merge on delete. A DP row carried down the tree for fuzzy matching, with pruning. |

### Making top-k fast in production

Collecting every word under `"a"` and sorting them is far too slow for a real search box with millions of words. Two standard fixes:

1. **Store the top k at every node.** Update the lists on insert. A query is then one walk down the prefix plus reading a list: O(prefix length). It costs memory and makes frequency updates more expensive.
2. **Precompute offline.** Real typeahead systems often rebuild the trie (with top-k lists) from search logs every few hours, and serve it read-only. Fresh trending queries are merged in from a separate small structure.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// insert: split an edge when the word leaves it part-way
const common = commonPrefixLength(child.label, rest);
if (common === child.label.length) { node = child; rest = rest.slice(common); continue; }
const mid = newNode(child.label.slice(0, common));
child.label = child.label.slice(common);
mid.children.set(child.label[0]!, child);
node.children.set(mid.label[0]!, mid);
node = mid;
rest = rest.slice(common);

// delete: drop an empty leaf, then merge a single-child non-word node
if (node.children.size === 0 && node !== this.root) { parent.children.delete(node.label[0]!); node = parent; }
if (node !== this.root && !node.end && node.children.size === 1) {
  const [only] = node.children.values();
  node.label += only!.label; node.children = only!.children; node.end = only!.end; node.freq = only!.freq;
}

// fuzzy: one edit-distance row per character of the path
const nextRow = (row: number[], ch: string): number[] => {
  const out = new Array<number>(m + 1);
  out[0] = row[0]! + 1;
  for (let j = 1; j <= m; j++) {
    out[j] = Math.min(row[j]! + 1, out[j - 1]! + 1, row[j - 1]! + (prefix[j - 1] === ch ? 0 : 1));
  }
  return out;
};
// in the walk: best = min(best, row[m]); if min(row) > 1, stop and (if best <= 1) collect the whole subtree
```

## Complexity

With prefix length `p`, `M` matching words, `L` total characters in those words, and `N` total nodes:

| Operation | Time | Notes |
| --- | --- | --- |
| `insert`, `has`, `frequency`, `delete` | O(word length) | |
| `startsWith` | O(p + L + M log M) | Walk, collect, sort. |
| `suggest` | O(p + L + M log M) | A size-k heap makes it O(M log k). Precomputed top-k lists make it O(p + k). |
| `fuzzySuggest` | O(visited characters × p) | Pruning keeps "visited" small for real prefixes. |
| `nodeCount` | O(N) | |
| Space | O(N) nodes, at most 2 × words with a radix tree | A plain trie can need one node per character. |

## Common mistakes

1. **Treating a prefix as a word.** Without an `end` flag, `has('ca')` returns true after inserting `car`.
2. **Increasing `size` on duplicate inserts.**
3. **Not splitting an edge** when a new word shares only part of it, for example inserting `test` next to `team`.
4. **Deleting a node that still has children**, which loses all longer words.
5. **Not merging after delete**, so the tree is no longer compressed and `nodeCount` drifts.
6. **Fuzzy matching against whole words** instead of prefixes. The user is still typing, so `"aple"` should suggest `"apples"` too.
7. **Pruning when only the last cell is above 1.** The row can still come back down (a later character may match). Prune only when the minimum of the whole row is above 1.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| membership, prefixes aren't words | Mistake 1. |
| duplicate insert | Mistake 2. |
| startsWith order and misses | Sorting, and prefixes longer than any word. |
| prefix ending mid-edge | The radix walk handles prefixes that stop inside a label. |
| frequency adds weights | Popularity accumulates. |
| suggest top-k and ties | Ranking rule, exactly as specified. |
| k = 0, large k, invalid k | Edge cases. |
| 13 nodes for the classic example | Proves the tree really is compressed (mistake 3). |
| delete re-compresses to 11 | Mistake 5. |
| delete a word that prefixes others | Mistake 4, and merging `car` + `d` into `card`. |
| delete everything | No leftover nodes. |
| fuzzy matches | Insertion, deletion and substitution, against prefixes (mistake 6). |
| exact before fuzzy | Distance beats frequency in the ranking. |

## How to test

```bash
cd practice/sde
npm test -- 031
npx vitest 031                  # watch mode
npx vitest run 031 -t "L2"      # one level
npm run test:solution -- 031
```

## Follow-up questions to expect

- **"Design typeahead for 100 million users."** Serve a read-only trie (or a sorted list of prefixes with precomputed top-k) from memory on many replicas, sharded by prefix if it's too large. Rebuild it from query logs offline. Cache hot prefixes at the edge (CDN), because short prefixes like `"a"` are extremely common. Debounce requests on the client.
- **"How do you keep frequencies fresh?"** Stream search events into an aggregator (Kafka plus a streaming job) that counts queries over a time window with decay, and periodically publishes a new trie. Real-time trending terms can be blended in from a small separate store.
- **"Why not just use a database `LIKE 'abc%'` query?"** With an index it works for prefix matches on small data. It doesn't rank by popularity, doesn't handle typos, and adds a network hop per keystroke. Search engines like Elasticsearch offer completion suggesters built on finite-state structures for this.
- **"Support two typos, or typos anywhere in the word?"** The same DP row works with a threshold of 2. The search space grows quickly, so engines use Levenshtein automata (Lucene does) or limit typos by word length, for example 0 typos for 1 to 4 characters, 1 for 5 to 8, 2 beyond that.
- **"Memory is still too high."** Beyond radix compression: store the trie as arrays instead of objects, share common suffixes too (a DAWG or finite-state transducer, which is what Lucene uses), and keep only the top few completions per node.
