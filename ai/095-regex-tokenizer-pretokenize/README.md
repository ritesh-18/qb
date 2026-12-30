# 095 · Pre-tokenizer (GPT-style Regex)

**Topic:** tokenization · **Why it matters:** before BPE runs, GPT-style tokenizers cut text into word-like pieces with a regular expression. That step decides why `" hello"` and `"hello"` are different tokens, why contractions split, and why token counting can be cached per word.

Write the regex splitter and a small vocabulary encoder on top of it. Write your code in `src/index.ts`. (See question 001 for BPE itself; this question is the step before it.)

```bash
npm test -- 095
npm run test:solution -- 095
```

**Golden rule for every splitter:** the chunks must join back to the exact original text. `split(text).join('') === text`.

---

## L1 · Split into word, number, punctuation and space chunks

```ts
splitBasic('pay 500 now!');  // ['pay', ' 500', ' now', '!']
splitBasic('a   b');         // ['a', '  ', ' b']
classify(' 500');            // 'number'
```

`splitBasic(text): string[]` uses **ASCII** classes. Match these alternatives, in this order, from left to right:

1. an optional single space, then one or more ASCII letters `[A-Za-z]`
2. an optional single space, then one or more digits `[0-9]`
3. an optional single space, then one or more characters that are not whitespace, ASCII letters or digits
4. a run of whitespace that is **not** followed by a non-space character (so the last space before a word is left for that word)
5. any other run of whitespace

Consequences: `'a\nb'` → `['a', '\n', 'b']` (only a space, not a newline, attaches to a word); trailing whitespace is one chunk; non-ASCII letters like `ï` count as "other", so `'naïve'` → `['na', 'ï', 've']`. Empty text → `[]`.

`classify(chunk): 'word' | 'number' | 'punct' | 'space'` looks at the chunk with leading whitespace removed: nothing left → `'space'`; first character is a Unicode letter → `'word'`; a Unicode number → `'number'`; otherwise `'punct'`. An empty chunk throws a `RangeError`.

## L2 · Contractions and Unicode letters

`splitGPT(text): string[]` is the GPT-2 pattern with two changes. Alternatives, in order:

1. a contraction, matched **case-insensitively**: `'s`, `'t`, `'re`, `'ve`, `'m`, `'ll`, `'d`
2. an optional space, then one or more Unicode letters **or combining marks** (`\p{L}` or `\p{M}`)
3. an optional space, then one or more Unicode numbers (`\p{N}`)
4. an optional space, then one or more characters that are not whitespace, letters, marks or numbers
5. and 6. the same two whitespace rules as L1

```ts
splitGPT("I'm sure they'll go"); // ['I', "'m", ' sure', ' they', "'ll", ' go']
splitGPT('नमस्ते दुनिया');         // ['नमस्ते', ' दुनिया']
```

Combining marks matter: Hindi vowel signs and accents written as a separate character (`e` + `\u0301`) are marks, not letters. Without `\p{M}`, Hindi words get cut into pieces.

## L3 · Byte fallback and cached word encodings

`new ChunkEncoder(vocab: string[], { cacheSize = 10_000 })`. Token ids `0–255` are raw bytes; `vocab[i]` has id `256 + i`. Throw a `RangeError` for an empty or duplicate vocab entry, or a `cacheSize` that isn't a positive integer.

- `encodeChunk(chunk): number[]`: from left to right, take the **longest** vocab string that matches at the current position. If none matches, emit the UTF-8 bytes of the current **code point** (byte fallback), so an emoji becomes 4 byte tokens, never half a surrogate pair.
- `encode(text)`: split with `splitGPT`, then encode each chunk, using a cache keyed by the chunk string. `count(text)` is `encode(text).length`.
- The cache holds at most `cacheSize` chunks. When it's over, evict the **oldest inserted** entry.
- `cacheStats(): { hits, misses, size }`, counted per chunk lookup.
- `decode(ids)` returns the exact original text: join the bytes of all ids, then decode UTF-8 **once**. Unknown id → `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
