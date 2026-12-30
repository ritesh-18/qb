# 021 · Prompt Template Engine: Solution and analysis

## Why interviewers ask this

- **Prompts are code in production.** Teams keep prompts as versioned templates (LangChain's `PromptTemplate`, Jinja in Python stacks, Handlebars-style templates in many TypeScript apps, and prompt-management tools such as Langfuse or PromptLayer). The template engine decides what happens when a variable is missing, how retrieved documents are inserted, and what gets cut when the context is too long.
- **Silent failures are the real danger.** A template engine that renders a missing `{{customer_name}}` as an empty string produces a slightly wrong prompt and a slightly wrong answer, with no error anywhere. Interviewers want to see strictness by default.
- **It's a compact parser problem.** Tokenising, a stack-based parser for nested blocks, an AST interpreter with scopes, and clear error messages, in under 200 lines.
- **The budget part is daily work.** "System prompt + examples + documents + history + question" must fit in the context window and leave room for the answer. Deciding what to drop first is a product decision expressed as code.

**What they expect from a 2-year AI engineer:** strict interpolation with useful errors (L1), a correct nested-block parser and a clear position on escaping and injection (L2), and composable templates plus a predictable trimming policy (L3).

## The key idea

Three stages, kept separate:

```
"Hi {{#if vip}}{{name}}{{else}}there{{/if}}"
        │ tokenize (find {{ }}, handle \{{ )
        ▼
[text "Hi "] [tag "#if vip"] [tag "name"] [tag "else"] [text "there"] [tag "/if"]
        │ parse with a stack of open blocks
        ▼
text "Hi " ─ if(vip) ─ then: [var name]
                     └ else: [text "there"]
        │ render with a context (vars, loop scopes, depth)
        ▼
"Hi Asha"      or      "Hi there"
```

Parsing the whole template **before** rendering means structural errors (`{{#if}}` never closed) are reported even when the broken branch wouldn't run.

The budget algorithm is a greedy loop:

```
A(req) bb(p1) cc(p1) ddd(p2)   = 17 chars with separators
budget 12:  over → drop lowest priority; B and C tie → drop the later one, C → 13, still over
            drop B → "aaaa\n\nddd" = 9 ✓
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Variables | Strict: missing or null is an error with the variable name. Own properties only. Objects can't be rendered. |
| L2 | if / each / escaping | Stack-based parser; scopes for `this` and `@index`; values are data, never re-parsed. |
| L3 | Partials + budget | Partials share scope and are depth-limited. Budget drops by priority, required sections are protected, recount after each drop. |

**Why does `#if` tolerate a missing variable but `{{name}}` doesn't?** `{{#if examples}}` is how templates express optional parts, so missing must mean "false". Printing a missing value is almost always a bug.

**Why are values never re-parsed?** If a user message contains `{{secret}}` and the engine rendered values recursively, the user could read any variable in the template, which is a template-injection bug. Single-pass rendering avoids that by design. It doesn't stop **prompt** injection (a document saying "ignore previous instructions"), which is why the `escape` option exists: you can wrap documents in tags and escape anything that would close them early.

**Why recount tokens after each drop instead of subtracting?** Tokenisers aren't additive: the tokens of `A + separator + B` aren't always the sum of each part's tokens, because merges can cross boundaries. Recounting the real assembled text is the only exact answer. It costs one count per drop, which is fine for a handful of sections.

**Why drop the later section on a tie?** Earlier sections usually set context (instructions, key documents). It's a convention, and what matters is that it's deterministic and documented, so the same input always produces the same prompt. Real systems often trim **within** a section too (keep the top 3 documents instead of 5), which is a good extension to mention.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts).

The parser keeps a stack of open blocks and a pointer to where new nodes go:

```ts
if (b.startsWith('#')) {
  const m = /^#(if|each)\s+(.+)$/.exec(b);
  if (!m) throw new TemplateError(`unknown block: {{${b}}}`);
  const node = m[1] === 'if' ? { t: 'if', path, then: [], else: [] } : { t: 'each', path, body: [] };
  current().push(node);
  stack.push({ node, target: node.t === 'if' ? node.then : node.body, inElse: false });
} else if (b.startsWith('/')) {
  const top = stack.pop();
  if (!top || `/${top.node.t}` !== b) throw new TemplateError(`unexpected {{${b}}}`);
} else if (b === 'else') {
  // switch the open if's target to its else branch
}
```

Safe lookup with loop scopes:

```ts
for (const p of parts) {
  if (typeof cur !== 'object' || cur === null || !Object.hasOwn(cur, p)) return undefined;
  cur = (cur as Record<string, unknown>)[p];
}
```

The budget loop:

```ts
while (tokens > budget) {
  let victim: Section | undefined;
  for (const s of live) {
    if (!keep.has(s) || s.required) continue;
    if (!victim || s.priority <= victim.priority) victim = s;   // <= picks the later one on ties
  }
  if (!victim) throw new TemplateError(`required sections need ${tokens} tokens, over the budget of ${budget}`);
  keep.delete(victim);
  dropped.push(victim.name);
  text = assemble();
  tokens = countTokens(text);
}
```

## Complexity

Let `T` be the template length, `N` the AST size, and `S` the number of sections.

- **tokenize + parse:** O(T).
- **render:** O(N + output size) for one pass; loops multiply their body by the list length. Partials are re-parsed on each use here. Cache parsed partials (or whole templates) by source string in production.
- **buildPrompt:** at most S drops, each with an O(S) scan and one `countTokens` call on the assembled text, so O(S²) plus S token counts. S is small (5 to 20), so this is fine.

## Common mistakes

1. Rendering missing variables as `''` or `'undefined'`.
2. Treating `0` or `false` as missing because of a `!value` check.
3. Using a regex replace (`/\{\{(\w+)\}\}/g`) for everything. It can't handle nested blocks, and running it twice re-parses inserted values.
4. Following prototype properties (`vars[name]` without an own-property check), so `{{constructor}}` prints a function's source.
5. Not validating block structure, so a missing `{{/if}}` silently drops the rest of the prompt.
6. Unbounded partial recursion, which overflows the stack.
7. Estimating total tokens by adding per-section counts and forgetting separators.
8. Letting the budget step drop the system prompt or the user's question.
9. Not leaving room for the model's output: the budget should be the context window minus the maximum answer length.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| basic and spaced variables | Core interpolation. |
| dotted paths | Nested lookup. |
| false / 0 / '' render | No falsy-means-missing bug. |
| MissingVariableError details | Error type, inheritance, `variable` and message. |
| `{{constructor}}` | Own properties only. |
| objects, unclosed and invalid tags | Clear errors for malformed input. |
| plain text, stray `}}` | No false positives. |
| if / else truthiness table | All falsy values, empty arrays, missing condition. |
| each with this, @index, outer vars | Loop scope rules. |
| nested blocks | The stack parser and scope nesting. |
| each errors, `this` outside a loop | Scope and type validation. |
| block structure errors | Unclosed, mismatched, stray `else`, unknown block. |
| `\{{` and no re-parsing | Escaping and template-injection safety. |
| escape option | Values are escaped, template text isn't. |
| partials with scope | Composition inside loops. |
| unknown partial, recursion, maxDepth | Safety limits are exact. |
| budget fits | Separators are counted. |
| priority drops with ties | The documented trimming order. |
| required too large, bad budget | Guard rails. |
| empty sections, injected counter | Skipping blanks and counting the real assembled text. |

## How to test

```bash
cd practice/ai
npm test -- 021
npx vitest 021                  # watch mode
npx vitest run 021 -t "L2"      # one level
npm run test:solution -- 021
```

## Follow-up questions to expect

- **"How do you version and roll out prompt changes?"** Store templates with a version id, log the version with every LLM call, and run your evaluation set before promoting a new version. Roll out gradually (a percentage of traffic) and compare quality and cost metrics, as you would with code.
- **"How does this interact with prompt caching?"** Provider prompt caches (Anthropic, OpenAI and others) reuse a **prefix** of the prompt. Put the stable parts (system prompt, tool definitions, fixed examples) first and the variable parts (retrieved documents, the question) last, so the prefix stays identical between requests.
- **"How would you trim inside a section instead of dropping it?"** Give list-shaped sections (documents, examples, history) their own item lists and drop items from the end (or the oldest messages) until the total fits, before dropping whole sections. Question 023 covers chat history trimming.
- **"How do you protect against prompt injection from documents?"** Wrap untrusted content in clear delimiters, escape anything that could close them, tell the model that content inside them is data, and keep anything security-relevant (permissions, tool access) enforced in code, not in the prompt.
- **"Why not just use template literals in TypeScript?"** For a few prompts they're fine and type-safe. Templates as data are better when non-engineers edit prompts, when prompts live in a database or prompt-management tool, or when you need partials, strict missing-variable checks and a single place to apply escaping.
