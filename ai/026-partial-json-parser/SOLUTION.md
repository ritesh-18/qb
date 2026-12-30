# 026 · Streaming Partial JSON Parser: Solution and analysis

## Why interviewers ask this

- **Structured output is streamed too.** When you ask a model for JSON (OpenAI structured outputs, tool calling, Anthropic tool use), it still arrives token by token. Tool-call arguments in particular arrive as string fragments like `{"ci` then `ty": "Pu` then `ne"}`. Products such as v0, Cursor and many "generative UI" demos render a form, a table or code while the JSON is still incomplete. The Vercel AI SDK's `streamObject` and the `partial-json` npm package do exactly what L2 does.
- **It's a parser question in disguise.** You have to track state (inside a string, escape, nesting depth) and reason about what "complete" means for each JSON type. Numbers are the classic trap: `12` at the end of the input is not finished.
- **It rewards careful edge cases.** Half a key, a dangling backslash, `tr` of `true`, a trailing comma. Each one either crashes a naive parser or shows the user wrong data.

**What they expect from a 2-year AI engineer:** a correct string-aware splitter (L1), a recursive-descent parser that is tolerant at the end of the input but still strict about real errors (L2), and a clear explanation of when a field is final, with a working update stream (L3). You should also mention the cost of re-parsing and when it matters.

## The key idea

A **prefix** of valid JSON can only be wrong in one place: the end. So write a normal recursive-descent parser (one function per JSON type, each calling the others) and change exactly one rule: **when you hit the end of input, return what you have instead of throwing**. Everywhere else, stay strict.

```
input:    {"user":{"name":"As       <- end of input here
object -> key "user" -> object -> key "name" -> string "As" (not closed)
result:   { user: { name: "As" } }
```

For L3, add a callback that fires when a value finishes. A value is finished when its terminator is in the input:

```
{"n":12      -> 12 usable, NOT complete (could become 123)
{"n":123,    -> complete: ',' proves the number ended  -> update ['n'] 123
```

Re-parsing the whole buffer on each chunk and emitting only the **new** completions works because completions happen in document order, and a longer prefix produces the same sequence plus new items at the end.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Split a stream into complete values | A tiny scanner: depth, in-string, escaped. `JSON.parse` the slice when depth returns to 0. |
| L2 | Best-effort parse of a prefix | Recursive descent that returns a "no value" marker at the end of input and throws on real errors. |
| L3 | Field-level updates | The same parser with an `onComplete(path, value)` hook; emit completions past the last emitted index. |

**Why L1 doesn't need a full parser.** To find where a value ends you only need to count brackets outside strings. Let `JSON.parse` do validation on the finished slice. This is how many NDJSON readers work.

**What to do with a half key or a half literal.** Showing `{ "bo": undefined }` or guessing that `tr` means `true` creates data that may never exist. Dropping them is the safe default. Some libraries let you choose; the `partial-json` package has flags for which types may be partial.

**Why the parser must stay strict.** If it accepts anything, a model that produced broken JSON (say, `{"a": x}`) shows garbage forever instead of failing early so you can retry. Tolerance applies only at the end of the input.

**Why containers complete after their children.** The parent's update carries the whole subtree, so a UI can wait for, say, `['address']` and render the full address at once, or listen to `['steps', 0]`, `['steps', 1]` to render a list item by item.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The object rule shows the pattern: return early at the end of input, throw on anything impossible.

```ts
private object(path: JsonPath): unknown {
  this.i++;
  const obj: Record<string, unknown> = {};
  for (;;) {
    this.ws();
    if (this.i >= this.s.length) return obj;            // end of input: close it
    const c = this.s[this.i]!;
    if (c === '}') { this.i++; this.done(path, obj); return obj; }
    if (c === ',') { this.i++; continue; }
    if (c !== '"') throw new SyntaxError(`expected key at position ${this.i}`);
    const key = this.string();
    if (!key.closed) return obj;                         // half a key: drop it
    this.ws();
    if (this.i >= this.s.length) return obj;
    if (this.s[this.i] !== ':') throw new SyntaxError(`expected ':' at position ${this.i}`);
    this.i++;
    const v = this.value([...path, key.value]);
    if (v === NONE) return obj;                          // key with no value yet: drop it
    obj[key.value] = v;
  }
}
```

Numbers are the subtle part:

```ts
private number(path: JsonPath): unknown {
  const consumed = /^-?\d*(\.\d*)?([eE][+-]?\d*)?/.exec(this.s.slice(this.i))![0];
  this.i += consumed.length;
  const atEnd = this.i >= this.s.length;
  const valid = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(consumed)?.[0];
  if (!atEnd) {
    if (valid !== consumed) throw new SyntaxError(`bad number '${consumed}'`);
    this.done(path, Number(consumed));                   // next char proves it's finished
    return Number(consumed);
  }
  return valid ? Number(valid) : NONE;                   // usable but not complete
}
```

L3 in full:

```ts
push(chunk: string): void {
  this.buf += chunk;
  const completed: FieldUpdate[] = [];
  new PartialParser(this.buf, (path, value) => completed.push({ path, value })).parse();
  for (; this.emitted < completed.length; this.emitted++) this.onUpdate(completed[this.emitted]!);
}
```

## Complexity

With `n` total characters and `c` chunks:

- **L1 push:** O(chunk length) to scan, plus `JSON.parse` once per finished value. (The restart after each value rescans only the shortened buffer.)
- **L2:** O(n) per call.
- **L3:** O(n) per push, so O(n × c) for the whole stream. For a 2 KB tool call streamed in 500 chunks that's about a million character steps, which is fine. For large documents, make the parser **incremental**: keep the parser's stack between pushes and resume where it stopped, which brings the total down to O(n).

## Common mistakes

1. Counting `{` and `}` without tracking strings, so `{"code":"if (x) {"}` breaks the splitter.
2. Treating `\"` as the end of a string, or forgetting that `\\"` *is* the end (escaped backslash, then a real quote).
3. Emitting a number as final at the end of the input. The UI then shows `1`, `12`, `123` as three "final" values.
4. Auto-completing `tr` to `true` or `{"a` to `{"a": null}`. That shows data the model never produced.
5. Making the parser tolerant everywhere, so truly broken output is never detected.
6. Repairing with string tricks (append `"}]` until `JSON.parse` succeeds). It needs to know the open-bracket stack anyway, and it breaks on escapes and half keys.
7. Emitting the same update more than once on every re-parse.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| value complete after second chunk, `pending` | Buffering across chunks. |
| back-to-back values and NDJSON | Several values in one chunk, and a remainder kept for the next. |
| braces and quotes inside strings, char by char | String and escape tracking, including `\\`. |
| junk between values; `end()` | Strictness at the top level and unfinished-stream detection. |
| complete JSON equals `JSON.parse` | The tolerant parser is still a correct parser. |
| closes strings, arrays, objects | The core L2 behaviour. |
| drops half keys and keys without values | No invented fields. |
| numbers, literals, escapes at the end | The awkward partial tokens. |
| every prefix parses | Tolerance holds at every cut point. |
| impossible input throws `SyntaxError` | Strictness away from the end. |
| each value once, in document order, parents after children | Exact update sequence. |
| number not final until followed | The number trap. |
| string not final until closing quote | Partial strings show in the snapshot but are not emitted. |
| same updates for any chunking | The prefix-stable design works. |

## How to test

```bash
cd practice/ai
npm test -- 026
npx vitest 026                  # watch mode
npx vitest run 026 -t "L2"      # one level
npm run test:solution -- 026
```

## Follow-up questions to expect

- **"How do you validate partial output against a schema?"** Validate the snapshot with every field optional (a "deep partial" version of the schema) while streaming, then validate the final value strictly. The AI SDK's `streamObject` works this way, and Zod 3 had `.deepPartial()` for building such a schema.
- **"Why not just ask the model for NDJSON or one field per line?"** That's a good alternative when you control the format: each line is complete JSON, so L1 is enough. Nested structures and tool calls still need L2.
- **"How would you make it O(n) overall?"** Keep the parser state (a stack of open containers, the current key, the partial token) between pushes and continue from the last position instead of starting over.
- **"What if the stream stops halfway (max tokens)?"** The snapshot is the best available data, but treat it as incomplete. Check the finish reason, and either ask the model to continue or retry with a larger limit. Never save a truncated object as if it were final.
- **"Could a user exploit this?"** If partial values trigger actions (for example, a tool runs as soon as `['command']` completes), a later part of the stream can't take it back. Only act on complete values, and act on tool calls only after the whole call has arrived.
