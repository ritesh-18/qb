# 008 · Encode and Decode Strings: Solution and analysis

## Why interviewers ask this

- **It's a tiny protocol design question.** "Join with a comma" fails as soon as a string contains a comma. Escaping works but is fiddly. **Length-prefix framing** is the robust answer, and it's how real protocols work: HTTP `Content-Length`, Redis's RESP protocol (`$5\r\nhello\r\n`), Protocol Buffers, Kafka records and TLS records all send a length before the data.
- **It tests whether you think about every possible input.** Empty strings, the empty list, strings containing your separator, strings containing digits, Unicode. A design that's "usually fine" fails here.
- **The streaming follow-up is how networks really behave.** TCP delivers a byte stream, not messages. A `read()` can return half a message or three and a half messages. Writing a decoder that handles any split is a real backend skill.

**At SDE-2 level, they expect you to:** reject delimiter-only designs with a concrete counterexample, implement length-prefixing with clean index handling, validate malformed input, and write a chunk-safe decoder (a small state machine).

## The key idea

Write the **length first**, then a marker, then the raw string. The decoder never searches inside the string. It reads the number, skips the `#`, and then takes exactly that many characters, whatever they are.

```
['a#b', '', '12']  ->  "3#a#b" + "0#" + "2#12"  =  "3#a#b0#2#12"

decode:
 i=0  read digits "3", expect '#', take 3 chars "a#b"      -> i=5
 i=5  read digits "0", expect '#', take 0 chars ""         -> i=7
 i=7  read digits "2", expect '#', take 2 chars "12"       -> i=11 (end)
```

The `#` inside `'a#b'` is never looked at as a separator, because the decoder already knows to take 3 characters.

## How to recognise this pattern

- "Serialise", "send over the network", "store a list in one field", "design a wire format".
- Data that can contain **any** character, so no delimiter is safe.
- Streaming input where messages can be split arbitrarily: you need framing plus a state machine.

Other problems that use it: **Serialize and Deserialize Binary Tree**, **Design a TinyURL codec**, **String Compression** (run-length encoding), and parsing of real protocols (Redis RESP, HTTP chunked encoding).

## Approaches

**1. Join with a delimiter: broken.** `['a,b']` and `['a', 'b']` both become `"a,b"`. Any delimiter you pick can appear in the data.

**2. Delimiter plus escaping: works, O(n), but fiddly.** Escape the delimiter and the escape character (`\` becomes `\\`, `,` becomes `\,`). The decoder must track whether the previous character was an escape. Easy to get wrong, and the output grows with the number of special characters.

**3. Length prefix: O(n), simple, any content.** Optimal.

```
encode: for s in strs: out += len(s) + "#" + s
decode: i = 0
        while i < n:
          read digits into len; expect '#'; out.append(s[i : i+len]); i += len
```

**4. Fixed-width length header** (for example, always 4 bytes): also common in binary protocols. No `#` needed, but it limits the maximum length and wastes space for short strings.

**How to talk through it:** "A plain delimiter fails because the strings can contain it; here's a counterexample. I could escape, but a length prefix is simpler and is what real protocols do. Each string becomes its length, a `#`, and the raw string. The decoder reads the length, then jumps exactly that many characters, so it never has to interpret the content."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Round trip anything | `len#str`, decoder jumps by length. |
| L2 | O(n) decode, strict validation | One index moving forward; `SyntaxError` with a position for each failure. |
| L3 | Arbitrary chunks | A state machine (`length` or `body`) that keeps its progress between pushes. |

### Validation: fail loudly

A decoder that silently returns garbage on bad input is a security and data-integrity problem: think of request smuggling, where two systems disagree about where a message ends. So `decode` checks each step:

- At least one digit before `#`. (`'#'` alone, `'-1#'` and `'+1#'` all fail.)
- A `#` right after the digits.
- Enough characters left for the declared length.

### Why a state machine for the stream

The tempting approach is "append the chunk to a buffer, then try to decode the whole buffer". If one big string arrives one character at a time, that rescans the buffer on every push: O(n²). The state machine remembers *where it is*: "I'm reading a length and I've read 2 digits so far", or "I'm reading a body and I still need 199,431 characters". Each character is handled once.

Body pieces are collected in an array and joined once when the string is complete. That avoids repeated string building, and it handles a surrogate pair (emoji) split across two chunks correctly, because the two halves are simply joined back together.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function decode(encoded: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < encoded.length) {
    let len = 0;
    const lenStart = i;
    while (i < encoded.length && isDigit(encoded.charCodeAt(i))) {
      len = len * 10 + (encoded.charCodeAt(i) - 48);
      i++;
    }
    if (i === lenStart) throw new SyntaxError(`expected a length at position ${i}`);
    if (i >= encoded.length || encoded[i] !== '#') throw new SyntaxError(`expected '#' at position ${i}`);
    i++;
    if (i + len > encoded.length) throw new SyntaxError(`length ${len} runs past the end of the input`);
    out.push(encoded.slice(i, i + len));
    i += len;
  }
  return out;
}

// StreamDecoder.push, body state: take as much as this chunk offers
const take = Math.min(this.remaining, chunk.length - i);
this.parts.push(chunk.slice(i, i + take));
this.remaining -= take;
i += take;
if (this.remaining === 0) this.finish(out);
```

`parseInt` is avoided on purpose: `parseInt('3abc')` returns 3 and `parseInt('-1')` returns -1, which would accept inputs the spec says to reject.

## Complexity

n = total encoded length.

| Function | Time | Space |
| --- | --- | --- |
| `encode` | O(n) | O(n) |
| `decode` | O(n) | O(n) |
| `StreamDecoder.push` | O(chunk length) amortised | O(size of the string in progress) |
| `StreamDecoder.end` | O(1) | |

## Common mistakes

1. **Using a delimiter without escaping**, or splitting on `#`. The tests include strings like `'3#abc'` and `'1#1#1#'`.
2. **Searching for the next `#` after reading a body**, instead of jumping by the length.
3. **Using `parseInt` or `Number`**, which accept signs, whitespace and trailing junk (`Number('') === 0`).
4. **Counting length in code points but slicing in code units** (or the reverse). `'😀'.length` is 2; pick one unit and use it consistently.
5. **No validation**: returning partial results or `undefined` for a length that runs past the end.
6. **A streaming decoder that assumes a chunk contains whole items**, or that the length and `#` arrive in the same chunk.
7. **Rescanning the whole buffer on every push**, which is quadratic for large strings arriving in small chunks.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| exact format | The spec is precise, so different implementations interoperate. |
| empty list, empty strings | `''` vs `['']` vs `['', '']` must all be distinct. |
| separators and digits inside strings | Catches delimiter-based designs (mistakes 1 and 2). |
| emoji, accents, newlines, NUL | Content is opaque; length is in code units (mistake 4). |
| 300 random round trips | Seeded lists drawn from awkward characters. |
| malformed inputs | Every validation rule, with `SyntaxError` (mistakes 3 and 5). |
| 100k strings | Linear decoding. |
| stream: incremental output | Strings come out as soon as they complete. |
| stream: a split at every position | Splits inside the length, at the `#`, inside a body and inside an emoji (mistake 6). |
| stream: random chunks | 200 seeded lists with random cuts. |
| stream: bad data and unfinished stream | `push` and `end` errors. |
| 200k characters, one per chunk | Catches buffer rescanning (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 008
npx vitest 008                  # watch mode
npx vitest run 008 -t "L3"      # one level
npm run test:solution -- 008
```

## Follow-up questions to expect

- **"Make it binary-safe and compact."** Use a fixed 4-byte big-endian length or a **varint** (7 bits per byte with a continuation bit, as in Protocol Buffers). Lengths should be in bytes of UTF-8, not UTF-16 code units, once you leave JavaScript strings.
- **"A malicious client sends `999999999999#`."** Enforce a maximum message size before allocating or waiting for the body, and close the connection if it's exceeded. Real servers (nginx, Redis with `proto-max-bulk-len`) do this.
- **"How would you detect corruption?"** Add a checksum (CRC32) per frame or per batch, as Kafka and TLS do. Length-prefixing alone can't tell you if bytes were flipped.
- **"Why not just use JSON?"** `JSON.stringify(list)` is a fine answer in practice: it escapes for you. The question is usually asking you to design the framing yourself. JSON also can't be decoded incrementally as easily and is bigger for binary data.
- **"How does HTTP do it?"** `Content-Length` is a length prefix for the whole body. `Transfer-Encoding: chunked` is exactly this problem: each chunk is a hex length, CRLF, the data, CRLF, ending with a zero-length chunk.
