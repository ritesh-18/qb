# 095 · Pre-tokenizer (GPT-style Regex): Solution and analysis

## Why interviewers ask this

- **It explains token counts people find surprising.** Why is `" hello"` one token and `"hello"` another? Why does `don't` become `don` + `'t`? Why does Hindi text cost more? The answers sit in the pre-tokenization regex, before BPE ever runs.
- **It's how real tokenizers are built.** OpenAI's GPT-2 tokenizer and `tiktoken` (the `cl100k_base` and `o200k_base` encodings) all start with a regex split. Hugging Face `tokenizers` calls this the pre-tokenizer stage. SentencePiece, used by Llama 2 and others, uses byte fallback for characters outside its vocabulary.
- **It tests careful regex and Unicode work.** Alternation order, lookahead, the `u` flag, Unicode properties, combining marks and surrogate pairs. Small mistakes change the output silently.

**What's expected from a 2-year AI engineer:** a correct, lossless split (L1), an understanding of why Unicode classes and contractions matter (L2), and the engineering reason pre-tokenization exists: it makes per-word caching possible (L3).

## The key idea

Pre-tokenization fences BPE in. Merges can only happen **inside** a chunk, never across chunk boundaries. That gives you three things:

1. **Sensible tokens.** A merge can't join the end of one word with the start of the next (`"o w"`), and letters don't merge with digits.
2. **The leading space belongs to the word.** `" world"` is a single unit, so the model learns "word at the start of text" and "word in the middle" as different tokens.
3. **Caching.** Text repeats at the word level. Encode each distinct chunk once, and long texts become a series of cache lookups.

```
"I'm  paying 500!"
 ├─ 'I'        word
 ├─ "'m"       contraction
 ├─ ' '        extra space (whitespace not followed by a non-space)
 ├─ ' paying'  word with its leading space
 ├─ ' 500'     number
 └─ '!'        punctuation
```

The trick with whitespace is `\s+(?!\S)`: match a run of whitespace that is not followed by a non-space character. For `"a   b"` it backs off by one, so the last space stays for `" b"`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | ASCII split, classify | Five ordered alternatives; one leading space joins the next chunk; lossless. |
| L2 | Contractions, Unicode | Contractions first (case-insensitive); `[\p{L}\p{M}]` so marks stay in words; `u` flag. |
| L3 | Vocab encoder | Greedy longest match per chunk, byte fallback per code point, bounded cache, decode once. |

**Why alternation order matters:** JavaScript regex alternation picks the **first** branch that matches at a position, not the longest. Contractions must come before the letter branch, or `'s` would be matched as punctuation `'` followed by the word `s`.

**Why include `\p{M}`?** The original GPT-2 pattern uses `\p{L}` only. In Hindi, vowel signs (like `े`) and the virama (`्`) are combining marks, so `\p{L}+` cuts `नमस्ते` into several chunks. Each piece then gets encoded separately, costing more tokens and producing odd boundaries. Adding `\p{M}` keeps the word whole. It's a small change with a real cost impact for Indian-language users.

**Why fall back to bytes?** Any vocabulary has gaps: new emoji, rare scripts. Byte fallback means the encoder never fails and never needs an "unknown" token. The cost is more tokens for rare characters.

**Why fall back per code point and not per UTF-16 unit?** JavaScript strings are UTF-16. An emoji is two code units (a surrogate pair). Encoding half a pair gives garbage bytes (`EF BF BD`, the replacement character). `codePointAt` plus `String.fromCodePoint` handles the whole character.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The two patterns:

```ts
const BASIC = / ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+/g;
const GPT = /'(?:s|t|re|ve|m|ll|d)| ?[\p{L}\p{M}]+| ?\p{N}+| ?[^\s\p{L}\p{M}\p{N}]+|\s+(?!\S)|\s+/giu;

export const splitGPT = (text: string) => text.match(GPT) ?? [];
```

Greedy longest match with byte fallback:

```ts
while (i < chunk.length) {
  let matched = 0;
  for (let len = Math.min(this.maxLen, chunk.length - i); len > 0; len--) {
    const id = this.ids.get(chunk.slice(i, i + len));
    if (id !== undefined) { out.push(id); matched = len; break; }
  }
  if (matched === 0) {
    const ch = String.fromCodePoint(chunk.codePointAt(i)!); // whole code point
    out.push(...enc.encode(ch));                            // its UTF-8 bytes are ids 0-255
    matched = ch.length;
  }
  i += matched;
}
```

The cache uses a `Map`, which keeps insertion order, so the oldest entry is `cache.keys().next().value`.

## Complexity

Let `n` be the text length, `c` the number of chunks and `L` the longest vocab entry.

- **split:** O(n). Each alternative is a simple character class, so there's no catastrophic backtracking.
- **encodeChunk:** O(m × L) for a chunk of length `m`, because each position tries up to `L` lengths, each a hash lookup on a slice (O(L) to hash). A trie makes it O(m × L) without the slicing.
- **encode with cache:** O(n) to split plus O(1) per repeated chunk. Natural text follows a long-tailed word distribution, so a modest cache gets a high hit rate.
- **Memory:** O(vocab) plus O(cacheSize × average chunk size).

## Common mistakes

1. **Forgetting the `u` flag.** Without it, `\p{L}` is a syntax error or a literal match, and emoji are treated as two characters.
2. **Putting contractions after the letter branch,** so they never match.
3. **Using `\s+` alone for whitespace,** which swallows the space a word should keep. Then `"a  b"` gives `'b'` instead of `' b'` and token ids change.
4. **Losing text.** Using `split` with a regex, or a pattern that can skip characters. Always test `chunks.join('') === text`.
5. **Ignoring combining marks,** which breaks words in Hindi and other scripts, and accented letters written in decomposed form.
6. **Byte fallback per UTF-16 unit,** which corrupts emoji.
7. **Decoding token by token** instead of joining all the bytes first. A single emoji can be spread over four byte tokens.
8. **An unbounded cache** in a long-running server, which slowly leaks memory on unique strings like ids and URLs.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| leading space attaches to the next chunk | The core GPT convention. |
| extra spaces, trailing spaces, newline | The `\s+(?!\S)` rule works. |
| letters, digits and symbols split apart | Alternation order and classes are right. |
| round-trip on varied inputs | The split is lossless. |
| ASCII classes cut `naïve` | Shows why L2 is needed. |
| classify | Kinds are computed from the first non-space character. |
| contractions in any case; lone quotes | Contraction branch is first and case-insensitive, and only real contractions match. |
| Unicode words with combining marks | `\p{M}` keeps Hindi and decomposed accents whole. |
| digits, emoji and mixed scripts round-trip | Unicode safety. |
| greedy longest match | `hello` beats `he` + `ll` + `o`. |
| byte fallback incl. emoji | Never fails, never splits a code point. |
| decode inverse, unknown id | Lossless and strict. |
| cache hits, misses, size; eviction | The cache works and is bounded. |
| bad vocab and cache size | Validation. |
| fast on repeated text | The cache pays off on long inputs. |

## How to test

```bash
cd practice/ai
npm test -- 095
npx vitest 095                  # watch mode
npx vitest run 095 -t "L2"      # one level
npm run test:solution -- 095
```

## Follow-up questions to expect

- **"How do newer encodings differ from GPT-2's pattern?"** `cl100k_base` (GPT-4) splits numbers into groups of at most three digits, so a long number doesn't become one rare token. It also lets a single non-letter character, not only a space, lead a word, and handles newlines specially. Number grouping helps arithmetic because the model sees consistent pieces.
- **"Why not split on spaces like `text.split(' ')`?"** You'd lose the spaces (not lossless), you couldn't separate punctuation from words, and languages without spaces between words (Chinese, Japanese, Thai) would become one giant chunk.
- **"Why greedy longest match? Is it optimal?"** It's what WordPiece does, and it's fast. It doesn't always give the fewest tokens: with vocab `{abc, ab, cdef}` and text `abcdef`, greedy takes `abc` and then needs `d`, `e`, `f` as bytes (4 tokens), while `ab` + `cdef` is 2. A dynamic-programming search finds the minimum. BPE uses ranked merges instead, as in question 001.
- **"How do you prevent special tokens being injected?"** Strip or escape strings like `<|endoftext|>` before encoding user text, or encode it with special tokens disabled. `tiktoken` raises an error by default when it sees special-token text, for this reason.
- **"How would you speed this up further?"** Replace the vocab map with a trie (or an Aho-Corasick automaton), cache per chunk with an LRU, and run on a worker thread for large batches. `tiktoken` does the hot path in Rust for the same reason.
- **"Why does Hindi cost more tokens?"** Each Devanagari character is 3 UTF-8 bytes, and vocabularies trained mostly on English have fewer merges for those byte sequences. Pre-tokenization that splits words at marks makes it worse. Newer tokenizers with larger, more multilingual vocabularies reduce the gap.
