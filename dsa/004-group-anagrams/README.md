# 004 · Group Anagrams

**Pattern:** arrays & hashing (canonical keys) · **Asked at:** Amazon, Meta, Uber, Goldman Sachs, Walmart

Given a list of words, put words that are anagrams of each other into the same group. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 004                  # your code
npm run test:solution -- 004     # the reference solution
```

---

## L1 · Group the words

```ts
groupAnagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat']);
// [['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']]
```

```ts
export function groupAnagrams(words: string[]): string[][];
```

- Words contain only lowercase letters `a` to `z`. A word may be the empty string `''`, which forms its own group with any other empty strings.
- **Order matters, so the output is predictable:**
  - Groups appear in the order of their **first** word in the input.
  - Inside a group, words keep their input order.
  - Duplicate words are kept: `['ab', 'ab']` gives `[['ab', 'ab']]`.
- An empty list gives `[]`.

## L2 · A linear-time key, and scale

Write the canonical key yourself instead of sorting each word.

```ts
export function anagramKey(word: string): string;

anagramKey('aab');   // '2,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0'
anagramKey('');      // '0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0'
```

- The key is the 26 letter counts for `a` to `z`, written as decimal numbers joined by `','`. It's O(k) for a word of length k, instead of O(k log k) for sorting.
- Two words are anagrams exactly when their keys are equal.
- `groupAnagrams` must group `100,000` words in well under 1.5 seconds. Comparing every pair of words is O(n²) and will time out.

## L3 · A live anagram index

Words arrive and leave over time (think of a word-game server). Build an index that answers "which stored words are anagrams of this one?"

```ts
export class AnagramIndex {
  add(word: string): void;
  remove(word: string): boolean;
  anagramsOf(word: string): string[];
  get groupCount(): number;
}

const idx = new AnagramIndex();
idx.add('listen'); idx.add('silent'); idx.add('stone');
idx.anagramsOf('enlist');   // ['listen', 'silent']   ('enlist' itself was never added)
idx.groupCount;             // 2
idx.remove('listen');       // true
idx.anagramsOf('enlist');   // ['silent']
```

- `add(word)` stores the word. Adding the same word twice stores it twice.
- `remove(word)` removes **one** stored copy of exactly that word. It returns `false` if the word isn't stored.
- `anagramsOf(word)` returns every stored word that's an anagram of `word`, in the order they were added. It returns `[]` if there are none. Changing the returned array must not change the index.
- `groupCount` is the number of non-empty groups. A group whose last word is removed no longer counts.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
