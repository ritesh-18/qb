# 001 · Token Counter (Byte-Pair Encoding)

**Topic:** tokenization · **Why it matters:** every cost estimate, context-window check and truncation in an LLM app depends on counting tokens.

Build a small BPE tokenizer in pure TypeScript, with no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 001
npm run test:solution -- 001
```

Byte-level BPE in one paragraph: turn the text into **UTF-8 bytes**, so each byte (0–255) is a starting token. Then apply learned **merges** in order. Each merge says "wherever token A is directly followed by token B, replace the pair with a new token C". Common pieces of words end up as single tokens.

---

## L1 · Encode, decode, count with given merges

```ts
const tok = new BPETokenizer([[104, 101]]);   // merge 'h'(104) + 'e'(101) into token 256
tok.encode('hehe');   // [256, 256]
tok.decode([256, 256]); // 'hehe'
tok.count('hehe');    // 2
```

- `new BPETokenizer(merges: Array<[number, number]>)`. Merge `i` creates token id `256 + i`. Merges may use tokens made by earlier merges.
- `encode(text)` takes the UTF-8 bytes and repeatedly applies the **lowest-ranked merge** present in the sequence (rank = position in the list) until none applies. This is how GPT-2 style BPE works.
- `decode(ids)` turns ids back into the exact original string. It must work for emoji and non-Latin text.
- `count(text)` returns `encode(text).length`.
- `encode` throws nothing for any string, including `''`.

## L2 · Train the merges

- `BPETokenizer.train(corpus: string, vocabSize: number)` returns a tokenizer.
- Start from bytes. At each step, count every adjacent pair, pick the **most frequent** one, and merge it everywhere, until the vocabulary reaches `vocabSize` or no pair occurs at least twice.
- **Tie-break:** among pairs with equal counts, pick the one that appears **first** in the current sequence. This keeps training deterministic.
- `vocabSize` must be at least 256, or throw a `RangeError`.
- Expose `merges` (read-only) and `vocabSize`.

## L3 · Count a chat and fit a budget

```ts
type Message = { role: 'system' | 'user' | 'assistant'; content: string };
```

- `countMessages(messages)`: each message costs `count(content) + 4` (the role and separators), and the whole chat costs 3 more for the reply primer. That's the convention OpenAI documents for its chat models. We use it with our own tokenizer.
- `fitToBudget(messages, maxTokens)` returns the longest chat that fits under `maxTokens` (≤) by **dropping the oldest non-system messages first**. All `system` messages are always kept. The **last** message is never dropped. If even system + last doesn't fit, throw an `Error` whose message contains `"budget"`.
- **Cache:** counting the same `content` twice must not re-encode it. Expose `cacheStats(): { hits, misses }`.

When you're done, read [SOLUTION.md](./SOLUTION.md).
