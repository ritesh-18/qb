# 141 · Implement Trie: Solution and analysis

## Why interviewers ask this

- **It checks that you can design a data structure from scratch**, not just call a library. There's no built-in trie in JavaScript, Java or Python, so you have to decide what a node holds and how the operations walk it.
- **It's the base for a whole family of problems:** autocomplete, spell checkers, Word Search II (question 142), longest common prefix, IP routing tables, and the "replace words" and "word break" problems.
- **It shows up in real systems.** Search boxes at Google and Amazon suggest completions from prefix structures. Routers use a binary trie on IP address bits to find the longest matching route. Some key-value stores and in-memory indexes use radix trees (compressed tries); for example, Redis uses one inside its Streams implementation.

**At SDE-2 level, they expect you to:** write L1 in about 10 minutes without bugs, then handle a follow-up such as deletion, counts or autocomplete without rewriting the node design. You should be able to say why a trie beats a hash set of words for prefix queries, and what it costs in memory.

## How to recognise this pattern

Clues in a problem statement that point to a trie:

- "prefix", "starts with", "autocomplete", "suggestions as the user types".
- Many words to check against at once, especially when searching a grid or a long string (one walk checks all words that share a prefix).
- Wildcards such as `.` that match any one character.
- Bitwise "maximum XOR of two numbers": a trie over the bits of each number.

Other problems that use it: **Word Search II** (142), **Search Suggestions System**, **Replace Words**, **Maximum XOR of Two Numbers in an Array**, **Design Add and Search Words Data Structure**.

## The key idea

Each node is one position in some word. Its children are keyed by the next character. A word is a path from the root.

```
insert: app, apple, apply, bat

        (root) pass=4
        /          \
      a pass=3     b pass=1
      |            |
      p pass=3     a pass=1
      |            |
      p pass=3     t pass=1 end=1
      end=1
      |
      l pass=2
     / \
    e   y
  end=1 end=1
```

Two counters on each node make every L2 question a single walk:

- `pass`: how many stored words pass through this node. `countWordsStartingWith(prefix)` is the `pass` of the node where the prefix ends.
- `end`: how many stored words end here. `countWordsEqualTo(word)` is the `end` of the node where the word ends.

A boolean `isEnd` flag is enough for L1, but it can't answer counts, and it makes deletion awkward: after erasing, you don't know whether any other word still lives below a node.

## Approaches

**1. Brute force: a list of words.** `search` and `startsWith` scan the list. O(N · L) per query, where N is the number of words.

```ts
startsWith(p) { return words.some((w) => w.startsWith(p)); }
```

**2. Better: a hash set of words, plus a hash set of every prefix.** On insert, add all L prefixes of the word to a second set. Both queries become O(L) average (hashing a string costs O(L)). The catch: it stores every prefix as a separate string, so memory is O(N · L²) characters, and erase is messy because you don't know whether another word still needs a prefix (you'd need a count map instead of a set, which is a trie with extra steps).

**3. Optimal: a trie.** Shared prefixes are stored once. Each operation is O(L). Erase is easy with `pass` counts.

**How to talk through it in an interview:** "A list is O(N) per query. A set of words handles `search` but not prefixes. I could store all prefixes in a map of counts, but that's O(L²) memory per word and it's really a trie in disguise. So I'll build the trie directly: a node per character, with a pass count and an end count."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `insert`, `search`, `startsWith` | Node = `Map<char, Node>` plus counters. One private `walk(s)` helper returns the node at the end of `s`, or `undefined`. Every query is built on it. |
| L2 | Multiset counts, `erase`, `size` | `pass` and `end` counters. Erase decrements `pass` along the path and **cuts off** a child whose `pass` reaches 0. `size` is just `root.pass`. |
| L3 | `suggest(prefix, k)`, `matchPattern` | `suggest` walks to the prefix node, then does a DFS that visits children in sorted order and stops after k words. `matchPattern` is a DFS that branches into every child on `.`. |

### Why `Map` and not a 26-slot array?

A 26-slot array is faster when the alphabet is known to be `a` to `z`, and that's what most textbook solutions use. A `Map` works for any characters (Unicode, digits, spaces), and the tests include `'Hello-World 42'`. Mention both and the trade-off: arrays waste memory for sparse nodes (26 pointers per node even if only one is used), maps cost more per entry but only store what's present.

### Why check before erasing?

`erase` first checks `countWordsEqualTo(word) > 0`. Without that check, erasing a word that's only a prefix (`'ap'` when `'app'` is stored) would decrement counters on a path that doesn't really hold that word, corrupting every count below it.

### Why does `suggest` stop early?

Autocomplete usually needs the first 5 or 10 results, not all 50,000 words under `a`. The DFS checks `out.length >= k` before each step, so the work is roughly O(L + k · average word length) in a well-balanced trie, plus sorting the children of each visited node. A production system would keep children sorted (or pre-store the top suggestions at each node) so it doesn't sort on every request.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
interface TrieNode { children: Map<string, TrieNode>; pass: number; end: number }

insert(word: string): void {
  let node = this.root;
  node.pass++;
  for (const ch of word) {
    let next = node.children.get(ch);
    if (!next) { next = newNode(); node.children.set(ch, next); }
    next.pass++;
    node = next;
  }
  node.end++;
}

erase(word: string): boolean {
  if (this.countWordsEqualTo(word) === 0) return false;
  let node = this.root;
  node.pass--;
  for (const ch of word) {
    const next = node.children.get(ch)!;
    next.pass--;
    if (next.pass === 0) { node.children.delete(ch); return true; } // prune the dead branch
    node = next;
  }
  node.end--;
  return true;
}

matchPattern(pattern: string): boolean {
  const chars = [...pattern];
  const dfs = (node: TrieNode, i: number): boolean => {
    if (i === chars.length) return node.end > 0;
    const ch = chars[i]!;
    if (ch === '.') {
      for (const child of node.children.values()) if (dfs(child, i + 1)) return true;
      return false;
    }
    const next = node.children.get(ch);
    return next ? dfs(next, i + 1) : false;
  };
  return dfs(this.root, 0);
}
```

## Complexity

L = length of the word, prefix or pattern. N = number of words. A = alphabet size.

| Operation | Time | Notes |
| --- | --- | --- |
| `insert`, `search`, `startsWith`, counts, `erase` | O(L) | One walk down the tree. |
| `size` | O(1) | `root.pass`. |
| `suggest(prefix, k)` | O(L + visited nodes · A log A) | Stops after k words. The `A log A` is sorting each visited node's children. |
| `matchPattern` | O(L) with no dots, up to O(A^d · L) with d dots | Each `.` can branch into every child. |
| Space | O(total characters inserted) | In the worst case, when no prefixes are shared. |

## Common mistakes

1. **Marking the end of a word with a boolean**, then not being able to support duplicates, counts, or a correct `startsWith` after erase.
2. **Confusing `search` and `startsWith`.** `search('app')` after inserting only `'apple'` must be false. Forgetting to check the end marker makes `search` behave like `startsWith`.
3. **Erasing a word that isn't stored.** Decrementing counters along a path for `'ap'` when only `'app'` exists corrupts the counts.
4. **Leaving dead branches after erase.** If a node's `pass` drops to 0 but it stays in the map, `startsWith` must check `pass > 0` instead of "node exists". Either prune or check counts; the solution does both.
5. **Assuming lowercase `a` to `z`.** `ch.charCodeAt(0) - 97` silently breaks on uppercase, digits or spaces.
6. **Returning duplicates from `suggest`.** Words inserted twice should appear once. Push a word when visiting its node, not once per copy.
7. **Wildcard DFS that returns too early.** On `.`, you must try every child and return true if *any* branch matches, not just the first child's answer.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds inserted words and rejects missing ones | Separates `search` from `startsWith` (mistake 2). |
| startsWith for any prefix, including the whole word | A word is a prefix of itself. |
| empty string and empty trie | `startsWith('')` depends on whether anything is stored; `''` can be a word. |
| case-sensitive, non-letter characters | Catches a hard-coded 26-letter array (mistake 5). |
| random words vs list reference (L1) | A brute-force reference written inside the test checks hundreds of queries. |
| counts duplicates and prefixes | The multiset behaviour of `pass` and `end`. |
| erase one copy at a time | Erase returns false for prefixes and missing words (mistake 3). |
| erasing the last word under a prefix | `startsWith` must become false again (mistake 4). |
| random inserts and erases vs reference | Checks the counters stay consistent through hundreds of mixed operations. |
| 100k inserts and 100k prefix counts | A list scan would take billions of steps; the trie takes about a million. |
| suggest order, k, duplicates | Lexicographic order, distinct words, `k = 0`. |
| suggest after erase | Suggestions must reflect deletions. |
| matchPattern with `.` | Branching on wildcards and exact length. |
| matchPattern only matches whole words | `a.` mustn't match `abc`. |
| suggest vs sorted filter on random data | Order and cut-off against a simple reference. |

## How to test

```bash
cd practice/dsa
npm test -- 141
npx vitest 141                  # watch mode
npx vitest run 141 -t "L2"      # one level
npm run test:solution -- 141
```

## Follow-up questions to expect

- **"The trie uses too much memory. What can you do?"** Compress chains of single-child nodes into one edge labelled with a string; that's a **radix tree** (also called a Patricia trie). For a fixed alphabet, use arrays instead of maps, or a double-array trie. For a static dictionary, a DAWG or FST (a finite-state transducer, used by Lucene for its term dictionary) shares suffixes as well as prefixes.
- **"Autocomplete must return the top 5 by popularity, not alphabetically."** Store a frequency per word. Either cache the top-k list at each node and update it on insert (fast reads, slower writes), or DFS from the prefix node with a size-k min-heap. Real search boxes precompute top suggestions offline because reads vastly outnumber writes.
- **"The dictionary has a billion words and doesn't fit on one machine."** Shard by prefix (for example, the first two characters) so every query goes to one shard. Hot prefixes like `a` or `th` need further splitting or replicas.
- **"How do you handle typos?"** Search the trie while tracking edit distance: walk the trie and keep one row of the Levenshtein table per node, pruning branches whose minimum distance already exceeds the limit. That avoids comparing against every word.
- **"Is a trie faster than a hash set for exact lookup?"** Not usually. Both are O(L), but a hash set has better memory locality. The trie wins when you need prefixes, ordered iteration, or many lookups that share prefixes.
