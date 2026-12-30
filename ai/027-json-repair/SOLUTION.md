# 027 · LLM JSON Output Repair: Solution and analysis

## Why interviewers ask this

- **Models are not JSON serializers.** Even with "reply only with JSON" in the prompt, you get `Sure! Here's the JSON:` and a code fence, a trailing comma, Python's `True`, or a comment explaining a field. Native structured-output modes (OpenAI's strict JSON schema mode, constrained decoding in some open-source servers) reduce this a lot, but many models, providers and older code paths don't have them. Libraries like `json_repair` (Python), `jsonrepair` (JavaScript) and the output parsers in LangChain exist because this problem is so common.
- **It shows judgement about where to fix things.** Some problems are safe to fix in code (a trailing comma). Some need the model (a missing required field). And some fixes are dangerous (guessing values). Interviewers want to see that you know which is which.
- **It's practical string processing:** a scanner that respects quotes and escapes, which is the same skill as questions 025 and 026.

**What they expect from a 2-year AI engineer:** robust extraction that handles fences and prose (L1), a repair pass that never touches string contents (L2), and a validation step whose errors are specific enough to feed back to the model (L3). Bonus points for saying "use the provider's structured output mode when you can, and keep this as a fallback".

## The key idea

A pipeline of cheap, safe steps first, and the expensive one (another LLM call) last:

```
model text
  │  extract: code fence? balanced {...}?          (free)
  ▼
candidate ──JSON.parse ok?──► value
  │ no
  │  repair: trailing commas, quotes, keys, True/None, comments   (free)
  ▼
JSON.parse ok? ──► value ──validate vs schema──► ok
  │ no                              │ issues
  ▼                                 ▼
issues ──────────────► repair prompt with exact paths ──► ask the model again
```

The scanner rule that makes repair safe: **track whether you are inside a string**. Every fix applies only outside strings. The text `"True, x: y, [1,]"` inside a string must come out unchanged, and the test checks that.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Extract from fences and prose | Collect candidates; the first that parses wins; else the first, for repair. |
| L2 | Repair | One left-to-right scanner. Copy strings verbatim; fix only outside them. |
| L3 | Validate and re-prompt | Return all issues with JSON paths; build a deterministic prompt with problems, schema and previous answer. |

**Why try several candidates (L1).** Prose often contains braces that are not JSON: `Set {x} to...`, or a template like `{name}`. Taking the first span blindly fails. Trying each candidate until one parses is cheap and fixes it.

**Why return the first candidate when nothing parses.** Because it's probably the broken JSON, and L2 can repair it. Returning `null` would lose it.

**Why trailing commas are removed when you meet `}` or `]`.** You only know a comma is trailing when you see what follows. Removing `,\s*` from the end of the output so far, at the moment you write a closing bracket, avoids lookahead and handles newlines and comments between the comma and the bracket (comments are already gone from the output).

**What not to repair.** Don't fill in missing fields, guess types (`"thirty"` → `30`) or close truncated output here. Those change meaning, so send them back to the model with a precise message. (Question 028 adds *safe* coercions with explicit rules.)

**Why the repair prompt includes paths.** "Your JSON is invalid" gives the model nothing to work with. `$.items[2].price: expected number, got string` tells it exactly what to change. Including the schema and the previous answer lets it fix the answer instead of starting over. Truncating the echo protects your token budget when the model rambled.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The repair scanner:

```ts
while (i < n) {
  const c = text[i]!;
  if (c === '"') {                                   // copy "..." verbatim
    let j = i + 1;
    while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
    out += text.slice(i, j + 1); i = j + 1;
  } else if (c === "'") {                            // '...' -> "..."
    // \' -> ',  " -> \"
  } else if (c === '/' && text[i + 1] === '/') {     // line comment
    while (i < n && text[i] !== '\n') i++;
  } else if (c === '/' && text[i + 1] === '*') {     // block comment
    const end = text.indexOf('*/', i + 2);
    i = end === -1 ? n : end + 2;
  } else if (/[A-Za-z_$]/.test(c)) {                 // a bare word
    // read the word; if ':' follows, quote it as a key; else map True/False/None
  } else if (c === '}' || c === ']') {
    out = out.replace(/,\s*$/, '');                  // drop a trailing comma
    out += c; i++;
  } else { out += c; i++; }
}
```

Validation collects every issue instead of stopping at the first:

```ts
export function validate(value: unknown, schema: Schema, path = '$'): Issue[] {
  const actual = typeOf(value);
  const ok = schema.type === 'integer' ? Number.isInteger(value) : schema.type === actual;
  if (!ok) return [{ path, message: `expected ${schema.type}, got ${actual}` }];
  if (schema.type === 'object') { /* missing required, then each present property */ }
  if (schema.type === 'array') { /* each item at path[i] */ }
  if (schema.enum && !schema.enum.includes(value)) { /* must be one of */ }
  return [];
}
```

## Complexity

With `n` characters of model output:

- **extractJson:** O(n) per fence plus O(n²) in the worst case for spans, because an unbalanced `{` scans to the end before the search moves on. Model outputs are a few KB, so this is fine. To guarantee O(n), scan once with a stack and record every balanced span.
- **repairJson:** O(n) scanning. The `replace` at each closing bracket only looks at the end of the output.
- **validate:** O(size of the value).
- **buildRepairPrompt:** O(issues + schema size + echo).

## Common mistakes

1. Using regular expressions over the whole text, like `s.replace(/'/g, '"')`, which breaks `"it's"` and every apostrophe in the content.
2. Removing "trailing commas" inside strings, such as `"a, b,]"`.
3. Taking the first `{` to the **last** `}` in the text. Prose after the JSON often contains a brace too.
4. Stopping validation at the first error, so the model fixes one thing per retry and you need five retries.
5. Error messages without paths (`"expected string"`): the model can't tell which field you mean.
6. Treating `typeof null === 'object'` and arrays as objects, which lets `null` and `[]` pass an object check.
7. Silently "fixing" meaning: guessing missing values or coercing types without rules.
8. Echoing a 20,000-character broken response back into the repair prompt.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| json fence, fence without language | The most common wrapper. |
| balanced object in prose with braces in strings | String-aware span finding. |
| skips a non-JSON candidate | Candidate selection, not "first brace wins". |
| first candidate when none parse | Hands broken JSON to the repair step. |
| no JSON / unparsable | Clear errors: `no JSON` vs `SyntaxError`. |
| trailing commas, with newline before `}` | Lookbehind-free comma removal. |
| single quotes with inner `"` and `\'` | Correct quote conversion and escaping. |
| unquoted keys, Python literals | Keys vs values decided by the following `:`. |
| comments | Line and block comments. |
| never changes text inside strings | The safety property of the whole scanner. |
| parseLenient end to end and hopeless input | The pipeline and its error type. |
| valid value; number accepts integers | No false positives. |
| every issue with a path, in order | Collect-all validation, exact paths and messages. |
| integer vs number, null, array | The `typeof` traps. |
| repair prompt layout and truncation | Deterministic, bounded prompts. |
| checkLlmOutput: ok, issues, unparsable | The three outcomes. |

## How to test

```bash
cd practice/ai
npm test -- 027
npx vitest 027                  # watch mode
npx vitest run 027 -t "L3"      # one level
npm run test:solution -- 027
```

## Follow-up questions to expect

- **"Why not always use the provider's JSON mode?"** Use it when you can: strict structured output with a schema largely removes parsing failures. Keep this layer anyway for models or providers without it, for streaming paths, and because "valid JSON" still isn't "correct data". Semantic validation (L3) is always needed.
- **"How many repair round trips would you allow?"** Usually one or two. Each costs latency and tokens, and if the model fails twice the prompt or schema is probably the problem. Log every repair so you can see which fields fail most and fix the prompt (question 028 builds this loop).
- **"Is it safe to repair JSON that drives actions?"** Repairs that only change syntax (commas, quotes) are safe. Anything that changes values should go back to the model or to a human. Never execute a tool call whose arguments you had to guess.
- **"How do you handle a response cut off by max tokens?"** Check the finish reason first. A truncated object is not a syntax problem: either raise the limit, ask the model to continue, or use the partial parser from question 026 and mark the result as incomplete.
- **"How would you measure this in production?"** Track the share of responses that parsed directly, needed repair, needed a re-prompt, or failed, per model and per prompt version. A rising repair rate after a model upgrade is an early warning.
