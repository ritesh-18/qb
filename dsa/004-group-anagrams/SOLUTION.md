# 004 · Group Anagrams: Solution and analysis

## Why interviewers ask this

- **It tests the "canonical key" idea.** Many grouping problems become easy once you find a key that's equal for things that belong together and different otherwise. Here the key is either the sorted word or its letter counts. The same idea groups shifted strings, isomorphic strings, equivalent file contents (by hash), or duplicate customer records.
- **It checks whether you can reason about the key's cost and correctness.** Sorting costs O(k log k) per word; counting costs O(k). Counting has a trap: without a separator, counts can collide (`"1" + "11"` and `"11" + "1"` both give `"111"`).
- **The live-index follow-up is a small design question.** Adding is easy; removing raises questions about cleanup, duplicates and returning internal state.

**At SDE-2 level, they expect you to:** reach the hash-map-of-keys solution quickly, explain sorted vs counted keys with complexity, get the separator right, and design a small class with clean add and remove semantics.

## The key idea

Map every word to a key that all its anagrams share, then bucket words by key.

```
word   sorted key   count key (a,b,c,...,t,...)
eat    aet          1,0,0,0,1,...,1,...
tea    aet          1,0,0,0,1,...,1,...
tan    ant          1,0,...,1(n),...,1(t)
bat    abt          1,1,0,...,1(t)

Map { aet -> [eat, tea, ate], ant -> [tan, nat], abt -> [bat] }
```

A JavaScript `Map` iterates in insertion order, so `[...map.values()]` gives the groups in order of their first word, with no extra sorting.

## How to recognise this pattern

- "Group things that are equivalent under some rule" (rearrangement, rotation, shift, same set of letters).
- You can describe each item by a **signature** that doesn't depend on order or other noise.
- A pairwise "is A equivalent to B?" check would make the brute force O(n²).

Other problems that use it: **Valid Anagram (003)** (compare two keys), **Group Shifted Strings** (key = differences between neighbouring letters), **Find Duplicate File in System** (key = file content), **Isomorphic Strings**.

## Approaches

**1. Brute force: O(n² · k log k).** For each word, compare it with the first word of every existing group.

```
groups = []
for w in words:
  find a group g with sorted(g[0]) == sorted(w); else create one
```

**2. Hash map with a sorted key: O(n · k log k) time, O(n · k) space.** The usual answer.

```
for w in words: map[sorted(w)].append(w)
```

**3. Hash map with a count key: O(n · k) time.** Better when words are long; for short words the 26-number key has a fixed cost of its own.

```
key = join(counts of a..z, ",")
```

**How to talk through it:** "Comparing every pair of words is O(n²). Instead I'll give each word a signature that's identical for anagrams: the sorted letters. That's O(k log k) per word, so O(n · k log k) total with one hash map. If words are long I'd switch to letter counts, which is O(k), but I have to put a separator between counts so 1 and 11 don't merge with 11 and 1."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Group words with a stable order | `Map<key, string[]>`; insertion order gives first-appearance order for free. |
| L2 | O(k) key; 100k words | Count key with `','` separators. |
| L3 | Live add, remove and query | Same map; remove one copy; delete empty groups; return copies. |

### Sorted key or count key?

| Key | Cost per word | Key length | Good when |
| --- | --- | --- | --- |
| Sorted letters | O(k log k) | k | Words are short, alphabet is large (Unicode) |
| 26 counts | O(k + 26) | about 52+ characters | Words are long, alphabet is small |

For typical English words (k around 8), both are fast. The count key wins for long strings like DNA reads. Sorting is easier to make Unicode-safe.

### Design choices in `AnagramIndex`

- **Delete empty groups.** Otherwise `groupCount` is wrong and the map leaks memory as words come and go.
- **Return a copy** from `anagramsOf`. Returning the internal array lets a caller push into your index.
- **`remove` is O(group size)** because of `indexOf` and `splice`. If groups can be huge, store a count per word inside each group (`Map<key, Map<word, count>>`) to make it O(1). You'd then lose the per-copy insertion order, which is the trade-off to mention.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function anagramKey(word: string): string {
  const counts = new Array<number>(26).fill(0);
  for (let i = 0; i < word.length; i++) counts[word.charCodeAt(i) - 97]!++;
  return counts.join(',');           // the separator prevents "1,11" vs "11,1" collisions
}

export function groupAnagrams(words: string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const w of words) {
    const key = anagramKey(w);
    const g = groups.get(key);
    if (g) g.push(w); else groups.set(key, [w]);
  }
  return [...groups.values()];
}

remove(word: string): boolean {
  const key = anagramKey(word);
  const g = this.groups.get(key);
  if (!g) return false;
  const i = g.indexOf(word);
  if (i === -1) return false;
  g.splice(i, 1);
  if (g.length === 0) this.groups.delete(key);
  return true;
}
```

## Complexity

n words, k = maximum word length.

| Operation | Time | Space |
| --- | --- | --- |
| `anagramKey` | O(k) | O(1), 26 counters |
| `groupAnagrams` | O(n · k) | O(n · k) |
| `AnagramIndex.add`, `anagramsOf` | O(k) plus the size of the returned group | O(total characters stored) |
| `AnagramIndex.remove` | O(k + group size) | |

## Common mistakes

1. **Count keys without a separator**, so `a×1, b×11` and `a×11, b×1` give the same key. The L1 collision test catches this.
2. **Using an object `{}` instead of a `Map`.** Keys like `"constructor"` or `"__proto__"` collide with built-in properties, and integer-like keys are reordered.
3. **Sorting the output groups** or words in a way the spec didn't ask for, which breaks the expected order.
4. **Mutating the input** by sorting words in place (`w.split('').sort()` is fine; it makes a copy).
5. **Leaving empty groups** after `remove`, so `groupCount` is wrong and memory grows.
6. **Returning the internal array** from `anagramsOf`.
7. **Removing every copy** instead of one, or removing an anagram of the word instead of the word itself.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Grouping plus the ordering rules. |
| empty input, single word, empty strings | Edge cases; `''` is a valid word. |
| duplicates and different counts | Duplicates are kept; `aab` and `abb` are not anagrams. |
| count collision | Catches keys without separators (mistake 1). |
| random vs brute force | 200 seeded lists compared against a pairwise grouping reference. |
| `anagramKey` exact format and long words | The key is specified exactly, including counts above 9. |
| `anagramKey` equal exactly for anagrams | The key's correctness property on random words. |
| 100k words | Pairwise grouping is far too slow. |
| index queries, remove one copy, group cleanup, returns a copy | The L3 semantics (mistakes 5, 6, 7). |

## How to test

```bash
cd practice/dsa
npm test -- 004
npx vitest 004                  # watch mode
npx vitest run 004 -t "L3"      # one level
npm run test:solution -- 004
```

## Follow-up questions to expect

- **"Words are Unicode, not a to z."** Use a sorted list of code points as the key (`[...w.normalize('NFC')].sort().join('')`), or a `Map` of counts serialised in sorted order. A fixed 26-array no longer works.
- **"100 million words across many machines."** It's a MapReduce job: the map step emits `(key, word)`, the shuffle sends equal keys to the same reducer, and the reducer collects each group. The key is what makes the work split cleanly.
- **"Can you make the key smaller?"** Hash the count vector (for example, a polynomial hash or assign each letter a prime and multiply). Smaller keys, but collisions become possible, so you need a check, and prime products overflow quickly.
- **"Find the largest anagram group in a stream with limited memory."** Keep counts per key only (not the words), and use a heap or a count-min sketch if even the keys don't fit.
