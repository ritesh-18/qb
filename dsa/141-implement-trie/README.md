# 141 · Implement Trie

**Topic:** trie (prefix tree) · **Asked at:** Google, Amazon, Microsoft, Uber, and most companies with search or autocomplete

Build a **trie**: a tree that stores strings one character per level, so that words sharing a prefix share the same path. It answers "is this word stored?" and "does any stored word start with this?" in time that depends only on the length of the query, not on how many words you've stored. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 141                  # your code
npm run test:solution -- 141     # the reference solution
```

**Input and output:** words are ordinary JavaScript strings (any characters, case-sensitive). The empty string `''` is a valid word.

**Constraints:** up to 100,000 words, each up to a few dozen characters. Every operation should take O(L) time, where L is the length of the word or prefix you pass in.

---

## L1 · insert, search, startsWith

```ts
const t = new Trie();
t.insert('apple');
t.search('apple');     // true
t.search('app');       // false: 'app' is only a prefix so far
t.startsWith('app');   // true
t.insert('app');
t.search('app');       // true
```

```ts
class Trie {
  insert(word: string): void;
  search(word: string): boolean;       // true if `word` was inserted (and not erased, see L2)
  startsWith(prefix: string): boolean; // true if at least one stored word starts with `prefix`
}
```

- `startsWith(word)` is true when `word` itself is stored, because every word starts with itself.
- `startsWith('')` is true if the trie holds at least one word, and false when it's empty.
- `search('')` is true only after `insert('')`.

## L2 · Counts, erase, and O(L) speed

The trie now behaves like a **multiset**: inserting the same word twice stores two copies.

```ts
get size(): number;                            // total words stored, counting duplicates
countWordsEqualTo(word: string): number;       // copies of exactly `word`
countWordsStartingWith(prefix: string): number;// stored words (with duplicates) that start with `prefix`
erase(word: string): boolean;                  // removes ONE copy; false if there was none
```

- After the last word under a prefix is erased, `startsWith(prefix)` must return false again. A trie that only clears an "end of word" flag gets this wrong.
- Every call must be O(L). The tests insert 100,000 words and ask 100,000 prefix counts in under 1.5 seconds. Scanning a list of words would need about 10 billion comparisons.

## L3 · Autocomplete and wildcard search

```ts
suggest(prefix: string, k: number): string[];
matchPattern(pattern: string): boolean;
```

- `suggest(prefix, k)` returns up to `k` **distinct** stored words that start with `prefix`, in lexicographic order (the order of JavaScript's default `Array.prototype.sort`, which compares UTF-16 code units). If the prefix is itself a word, it comes first. `k <= 0` returns `[]`.
- `matchPattern(pattern)` returns true if some stored word has exactly the pattern's length and matches it, where `.` matches any one character. For example, with `bad`, `dad` and `mad` stored, `.ad` and `b..` match but `..` doesn't.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
