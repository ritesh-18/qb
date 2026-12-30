# 026 · Streaming Partial JSON Parser

**Topic:** structured output, streaming · **Why it matters:** when an LLM streams JSON (structured output or tool arguments), the UI wants to show fields as they arrive, but `JSON.parse` throws until the very last `}`.

Build three tools for JSON that arrives in pieces. Write your code in `src/index.ts`. Use no libraries. You may call `JSON.parse` for complete values.

```bash
npm test -- 026
npm run test:solution -- 026
```

---

## L1 · Complete values from a stream of chunks

```ts
const s = new JsonStreamSplitter();
s.push('{"a":1}{"b"'); // [{ a: 1 }]
s.push(':2}');         // [{ b: 2 }]
```

- `push(chunk)` returns every top-level value that became complete in this chunk, in order. Values may be back to back or separated by whitespace or newlines (NDJSON).
- Top-level values are objects or arrays only. Any other non-whitespace character between values throws a `SyntaxError`.
- Braces, brackets and quotes **inside strings** don't count. Handle escapes (`\"`, `\\`).
- `pending` is `true` while part of a value is buffered (whitespace alone doesn't count).
- `end()` throws a `SyntaxError` if a value is unfinished.

## L2 · Best-effort parse of incomplete JSON

`parsePartialJson(text)` returns the most useful value it can from a **prefix** of a JSON document.

- Complete, valid JSON gives the same result as `JSON.parse`.
- Empty or whitespace-only input → `undefined`.
- Open strings, arrays and objects are closed: `'{"tags":["a","b'` → `{ tags: ['a', 'b'] }`.
- A key with no value yet is left out: `'{"a":1,"b":'`, `'{"a":1,"b"'` and `'{"a":1,"bo'` all give `{ a: 1 }`. A trailing comma is ignored.
- Numbers at the end keep their longest valid prefix: `12` → `12`, `1.` → `1`, `1e` → `1`, and `-` alone is dropped.
- A partial `true` / `false` / `null` (like `tr`) is dropped.
- A dangling backslash or a partial `\uXXXX` escape at the end of a string is dropped.
- Input that can **never** become valid JSON throws a `SyntaxError`: an unknown character (`{"a": x`), extra data after the top-level value (`[1, 2]]`), or a missing `:` / bad key position.
- Every prefix of a valid document must parse without throwing.

## L3 · Field-level updates

```ts
const s = new PartialJsonStream(({ path, value }) => console.log(path, value));
s.push('{"title":"Hi","ta');  // ['title'] 'Hi'
s.push('gs":["x"]}');         // ['tags', 0] 'x', then ['tags'] ['x'], then [] {...}
```

- `push(chunk)` calls `onUpdate({ path, value })` for every value that has become **complete**, exactly once, in document order. Paths use keys for objects and indexes for arrays. The root has path `[]`.
- Complete means:
  - string: its closing quote has arrived;
  - `true` / `false` / `null`: all letters have arrived;
  - number: a character after it has arrived (`12` might still become `123`);
  - object / array: its closing `}` / `]` has arrived. Children complete before their parent, so the parent's update comes after theirs, and its value is the whole subtree.
- The sequence of updates must be the same however the text is chunked.
- `snapshot()` returns `parsePartialJson` of everything pushed so far.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
