# 028 · Decode String

**Pattern:** stack · **Asked at:** Google, Amazon, Bloomberg, Cisco

A string is encoded with groups like `k[text]`, meaning `text` repeated `k` times. Groups can nest. Decode it, then answer questions about the decoded string **without** building it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 028                  # your code
npm run test:solution -- 028     # the reference solution
```

---

## L1 · Decode

```ts
export function decodeString(s: string): string;
```

- `s` contains lowercase letters, digits, `[` and `]`, and is always well-formed:
  - every `[` is directly preceded by a positive integer `k` (possibly several digits, like `12`),
  - digits only appear as repeat counts,
  - brackets are balanced.
- `k[text]` decodes to `text` repeated `k` times. `text` may itself contain groups, or be empty (`2[]` decodes to `''`).
- Letters outside any group are copied as they are. The empty string decodes to `''`.

```ts
decodeString('3[a]2[bc]');     // 'aaabcbc'
decodeString('3[a2[c]]');      // 'accaccacc'
decodeString('2[abc]3[cd]ef'); // 'abcabccdcdcdef'
```

## L2 · The length, without building it

```ts
export function decodedLength(s: string): number;
```

- Return the length of `decodeString(s)` in **O(|s|) time and O(depth) memory**, without building the decoded string.
- The decoded length can be up to `2^53` (for example `1000[1000[1000[1000[1000[a]]]]]` has length 10^15), so building the string is not an option.
- `decodeString` must also be efficient: the tests decode a 1,048,576-character result. Don't rebuild the whole result with `+=` in a loop.

## L3 · The k-th character

```ts
export function charAtDecoded(s: string, k: number): string;
```

- Return the character at 0-based index `k` of the decoded string, without building it.
- Throw a `RangeError` if `k` is not an integer, is negative, or is `>= decodedLength(s)`.
- Hint: inside `n[group]`, every copy of `group` is identical, so position `k` inside the repeat is position `k % length(group)` inside one copy.

```ts
charAtDecoded('2[ab3[c]]', 4);                       // 'c'   ('abcccabccc')
charAtDecoded('x1000[1000[1000[1000[1000[ab]]]]]y', 2e15 + 1); // 'y'
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
