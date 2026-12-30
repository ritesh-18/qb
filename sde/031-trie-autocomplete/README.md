# 031 · Autocomplete with a trie

**Topic:** tries, radix trees, ranking, edit distance · **Asked at:** search and product teams (Google, Amazon, Flipkart, Swiggy, Zomato, LinkedIn)

Build the engine behind a search box: store words, return completions for a prefix, rank them by popularity, and tolerate a typo. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 031          # your code
npm run test:solution -- 031   # the reference solution
```

---

## L1 · Insert words, prefix search

```ts
const ac = new Autocomplete();
ac.insert('car');
ac.insert('card');
ac.insert('care');
ac.has('car');          // true
ac.has('ca');           // false: a prefix isn't a word
ac.startsWith('car');   // ['car', 'card', 'care']
ac.size;                // 3
```

- `insert(word)` adds a word. Inserting an existing word doesn't change `size`. An empty word throws `RangeError`.
- `has(word)` is true only for inserted words, not for prefixes of them.
- `startsWith(prefix)` returns every word that starts with `prefix`, sorted alphabetically (plain JavaScript string order, `a < b`). An empty prefix returns all words. No match returns `[]`.
- Words are case-sensitive. Don't search a flat array: walk down a tree, one node (or edge) per step.

## L2 · Top-k suggestions by frequency

- `insert(word, weight = 1)` adds `weight` to the word's frequency every time it's called. `weight` must be a positive number, otherwise `RangeError`.
- `frequency(word)` returns the total, or 0 if `word` isn't a word.
- `suggest(prefix, k)` returns up to `k` words starting with `prefix`, **highest frequency first**, ties broken **alphabetically**. `k = 0` returns `[]`. A negative or non-integer `k` throws `RangeError`.

## L3 · Delete, compressed nodes, fuzzy prefix

- `delete(word): boolean` removes a word (returns `false` if it wasn't a word). Other words, including longer ones that start with it, must be unaffected.
- **Use compressed nodes (a radix tree):** each edge holds a string, not one character, and no node except the root has exactly one child unless it ends a word. After a delete, merge nodes again where needed.
  - `nodeCount()` returns the number of nodes, **not counting the root**.
  - The 7 words `romane romanus romulus rubens ruber rubicon rubicundus` need exactly **13** nodes. After deleting `romanus`, it's **11** (`an` and `e` merge into `ane`).
  - `test` and `team` need 3 nodes: `te`, `st`, `am`.
- `fuzzySuggest(prefix, k)` returns up to `k` words that have **some prefix within edit distance 1** of `prefix` (one inserted, deleted or substituted character). For example, `aple` matches `apple` (insert a `p`), `maple` (the prefix `maple` minus `m`) and `ample`.
  - Rank by distance (0 before 1), then frequency (high first), then alphabetically.
  - Walk the tree with an edit-distance row instead of generating every typo of the prefix, and stop exploring a branch once it can't get within distance 1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
