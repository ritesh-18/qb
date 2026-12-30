# 144 · Find All Pattern Occurrences (KMP)

**Topic:** string algorithms · **Asked at:** Google, Microsoft, Amazon, and any team that works on search, logs or text editors

Find every position where a pattern appears in a text, including overlapping ones, in **O(n + m)** time. The naive method compares the pattern at every position and can take O(n · m). The Knuth-Morris-Pratt (KMP) algorithm never moves backwards in the text. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 144                  # your code
npm run test:solution -- 144     # the reference solution
```

**Input:** two strings, `text` (length n) and `pattern` (length m). Characters are compared as JavaScript string elements (UTF-16 code units), case-sensitively.

**Output:** the 0-based start index of every occurrence, in increasing order.

**Constraints:** n up to about 300,000, m up to n.

---

## L1 · Find every occurrence

```ts
findAll('abababa', 'aba');   // [0, 2, 4]   overlapping matches count
findAll('aaaa', 'aa');       // [0, 1, 2]
findAll('abc', 'abd');       // []
```

```ts
export function findAll(text: string, pattern: string): number[];
```

- An empty pattern returns `[]` (we define it that way; some libraries say an empty pattern matches everywhere).
- A pattern longer than the text returns `[]`.

## L2 · Linear time with the prefix function

```ts
export function prefixFunction(s: string): number[];
```

- `prefixFunction(s)[i]` is the length of the longest **proper** prefix of `s.slice(0, i + 1)` that is also a suffix of it. "Proper" means shorter than the whole string. For example, `prefixFunction('aabaaab')` is `[0, 1, 0, 1, 2, 2, 3]`.
- `prefixFunction('')` is `[]`.
- Rewrite `findAll` to use it, so that the whole search is O(n + m).
- The tests search a 200,000-character string of `a`s for 100,000 `a`s (100,001 matches) in under 1.5 seconds. Naive comparison needs about 10 billion character checks for that. JavaScript's built-in `indexOf` in a loop is naive in the worst case too.

## L3 · Match a stream, one character at a time

Characters arrive one by one (from a socket, a log tail, a keyboard), and you can't keep the whole text.

```ts
const m = new StreamMatcher('aba');
[...'xababa'].map((c) => m.push(c)); // [false, false, false, true, false, true]
m.count;                              // 2
```

```ts
export class StreamMatcher {
  constructor(pattern: string);   // RangeError if pattern is empty
  push(ch: string): boolean;      // true if the stream now ends with the pattern; RangeError unless ch.length === 1
  get count(): number;            // matches seen so far
  reset(): void;                  // forget all progress and set count to 0
}
```

- Memory must stay O(m), no matter how long the stream is. Store the pattern's prefix function and the current match length, not the text.
- Overlapping matches count, as in L1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
