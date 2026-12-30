# 008 · Encode and Decode Strings

**Pattern:** arrays & hashing (length-prefix framing) · **Asked at:** Google, Meta, LinkedIn, Microsoft, and as a "design a wire format" warm-up

Turn a list of strings into **one** string, and back again, so that any strings survive the round trip, including empty strings and strings that contain your separator characters. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 008                  # your code
npm run test:solution -- 008     # the reference solution
```

---

## L1 · Length-prefixed encoding

Each string is written as its length, a `#`, then the string itself. Strings are simply placed one after another.

```ts
encode(['ab', '']);            // '2#ab0#'
encode(['a#b', '12']);         // '3#a#b2#12'
encode([]);                    // ''
decode('2#ab0#');              // ['ab', '']
decode(encode(['😀', '#3#'])); // ['😀', '#3#']
```

```ts
export function encode(strs: string[]): string;
export function decode(encoded: string): string[];
```

- The length is the string's `.length` (UTF-16 code units) written in decimal, with no sign and no padding.
- `decode(encode(x))` must equal `x` for **every** list of strings: empty strings, `#`, digits, newlines, emoji, anything.
- `decode('')` returns `[]`.

## L2 · Linear time and strict validation

- `decode` must run in O(total length). Decoding 100,000 strings (about 2 MB) must finish in well under 1.5 seconds.
- `decode` must reject malformed input by throwing a `SyntaxError`. That includes:
  - a length with no `#` after it: `'3abc'`
  - a length that isn't made of digits `0` to `9`: `'x#'`, `'-1#'`, `'+1#'`, `'#'` (empty length)
  - a length that runs past the end: `'5#abc'`
- Leading zeros in a length are accepted when decoding (`'02#ab'` is `['ab']`), but `encode` never writes them.

## L3 · A streaming decoder

Over a network, the encoded data arrives in chunks of any size. A chunk can end in the middle of a length, right after the `#`, or in the middle of a string.

```ts
export class StreamDecoder {
  push(chunk: string): string[];
  end(): void;
}

const d = new StreamDecoder();
d.push('3#ab');      // []            (still waiting for one character)
d.push('c1');        // ['abc']
d.push('#z0#');      // ['z', '']
d.end();             // ok: nothing left over
```

- `push` returns the strings that became complete with this chunk, in order. It may return `[]`.
- `push` throws a `SyntaxError` as soon as the data can't be valid (for example, a non-digit where a length is expected).
- `end()` throws a `SyntaxError` if the stream stopped in the middle of an item. Otherwise it does nothing.
- Each character must be processed in O(1) amortised time. Pushing a 200,000-character string **one character per chunk** must finish in well under 1.5 seconds, so don't rebuild or rescan the whole buffer on every push.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
