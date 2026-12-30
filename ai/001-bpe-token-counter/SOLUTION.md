# 001 · Token Counter (BPE): Solution and analysis

## Why interviewers ask this

- **Tokens are what AI engineers are billed and limited by.** Cost, context-window limits, rate limits (tokens per minute) and truncation are all measured in tokens. An engineer who guesses "about 4 characters" will eventually overflow a context window in production, or quote the wrong cost.
- **It tests whether you understand the model's input**, not just the API. If you know BPE, you can explain why Hindi or code uses more tokens than English, why `" hello"` and `"hello"` are different tokens, and why counts change between models.
- **It's a good LLD and algorithm exercise:** maps, sequence rewriting, determinism, UTF-8 edge cases and caching, all in about 100 lines.

**What they expect from a 2-year AI engineer:** encode, decode and count correctly with UTF-8 (L1), explain how training works and get it right (L2), and handle the real product problem of fitting a conversation into a budget (L3). In practice you'd use the provider's tokenizer, such as `tiktoken` or the token-counting endpoint. Say so, and say that building it yourself is how you understand where the numbers come from.

## The key ideas

### 1. Start from bytes, not characters
`TextEncoder` gives UTF-8 bytes. Every possible string is made of the 256 byte values, so the tokenizer can never meet an "unknown character". `é` is 2 bytes, most Hindi letters are 3, and `👋` is 4. That's the first reason non-English text costs more tokens.

### 2. Encode by **rank**, not left to right
Merges are learned in order, and the order is their priority. When encoding, look at all adjacent pairs, find the one with the **lowest rank**, merge every occurrence of it, and repeat. Merging left to right gives different tokens from the ones the model was trained on. The test `applies merges by rank` catches exactly this.

```
"abc", merges: rank0 = b+c, rank1 = a+b
left-to-right:  a+b first → [ab, c]   ✗ wrong
by rank:        b+c first → [a, bc]   ✓
```

### 3. Training is a greedy loop
Count all adjacent pairs, merge the most frequent, and repeat until the vocabulary is the size you want. A tie-break rule (first occurrence) keeps the result **deterministic**, because the same corpus has to give the same tokenizer on every machine.

### 4. Decode by joining bytes, then decode UTF-8 once
Each token id maps to its bytes. Join **all** the bytes, then call `TextDecoder` **once**. A single token can hold half of an emoji, so decoding token by token would garble the text.

## L1 → L2 → L3

| Level | Problem | Key decision |
| --- | --- | --- |
| L1 | Encode, decode, count | UTF-8 bytes; merge by rank; precompute `bytesOf[id]` for decode. |
| L2 | Train | Greedy most-frequent pair with a deterministic tie-break; stop when the best count is below 2. |
| L3 | Chats and budgets | Per-message overhead; keep system messages and the latest message, and drop the oldest first; cache counts by content. |

### The L3 decision interviewers probe
Why drop the **oldest** messages, and why **stop** at the first one that doesn't fit, instead of skipping it and keeping an older, shorter one? Because a conversation with a gap in the middle confuses the model: an answer whose question has gone missing. Keeping a continuous recent window is the safe default. Better approaches, which are good things to mention: **summarise** the dropped part into one message, or use **retrieval** over the older history.

Also mention that the overhead numbers (4 per message, 3 for the reply) are a convention for one model family. Real overhead differs between providers, and tool definitions and images use tokens too, so **leave a safety margin** and keep room for the model's reply (`maxTokens` minus the expected output).

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
encode(text: string): number[] {
  let ids = Array.from(new TextEncoder().encode(text));
  while (ids.length >= 2) {
    let bestRank = Infinity, bestPair: [number, number] | undefined;
    for (let i = 0; i < ids.length - 1; i++) {
      const r = this.rank.get(key(ids[i]!, ids[i + 1]!));
      if (r !== undefined && r < bestRank) { bestRank = r; bestPair = [ids[i]!, ids[i + 1]!]; }
    }
    if (!bestPair) break;
    ids = mergePair(ids, bestPair[0], bestPair[1], 256 + bestRank);
  }
  return ids;
}
```

`mergePair` scans once, replacing each non-overlapping `(a, b)` with the new id. For `aaa` with merge `a+a`, the result is `[aa, a]`, not two overlapping merges.

## Complexity

- **encode:** O(n × m) in the worst case, where n is the number of bytes and m is the number of merges applied, since each round rescans the sequence. Fine here. Production tokenizers first split text into words with a regular expression, cache each word's encoding, and use a priority queue, which makes it close to linear.
- **train:** O(V × n), where V is the number of merges, because pairs are recounted each round. Real trainers update pair counts incrementally instead.
- **count with cache:** O(1) for repeated content, which matters because chat apps re-count the same history on every turn.

## Common mistakes

1. Using `string.length` or `split('')`. JavaScript strings are UTF-16, so emoji are 2 code units and all your counts are off. Use `TextEncoder`.
2. Decoding token by token, which garbles multi-byte characters.
3. Merging left to right instead of by rank.
4. A non-deterministic tie-break in training.
5. Building pair keys as strings like `` `${a},${b}` ``. It works, but it's slower. A numeric key is better.
6. Truncating the chat by dropping the system prompt, or dropping the user's latest question.
7. Forgetting that the **reply** also needs room in the context window.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| no merges → UTF-8 bytes (`é` = 2 tokens) | You used bytes, not characters. |
| applies merges by rank | Catches the left-to-right mistake. |
| decode inverse with emoji and Hindi | Multi-byte safety and exact round trip. |
| tie-break, stops early, deterministic | Training rules are followed exactly. |
| compresses text it was trained on | The tokenizer actually helps. |
| fitToBudget cases | Oldest dropped first; system messages kept; impossible budgets fail loudly. |
| cache stats | Repeated content isn't re-encoded. |

## How to test

```bash
cd practice/ai
npm test -- 001                  # your code
npx vitest 001                   # watch mode
npx vitest run 001 -t "L2"       # one level only
npm run test:solution -- 001     # the reference
```

## Follow-up questions to expect

- **"Why do Hindi or Chinese use more tokens?"** More bytes per character, and the merges are mostly learned from English text.
- **"Why does `' hello'` differ from `'hello'`?"** Tokenizers usually keep the leading space as part of the word token. Spaces are part of the text.
- **"How do you count tokens for another provider's model?"** Use that provider's tokenizer or token-counting API. Counts differ between models, so never reuse one model's count for another.
- **"How would you make encode fast?"** Pre-split into words with a regular expression, cache per word, and use a heap of pair ranks over a linked list of tokens.
- **"What's a special token?"** An id reserved for markers such as end-of-text or the start of a role. Never let user text produce one, or users can inject fake role boundaries.
