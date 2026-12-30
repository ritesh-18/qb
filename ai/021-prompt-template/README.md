# 021 · Prompt Template Engine

**Topic:** prompt engineering infrastructure · **Why it matters:** prompts in production are templates: a system prompt, retrieved documents, examples, history and the question, filled in per request and trimmed to fit the context window. A small, strict template engine prevents silent bugs like an empty `{{name}}` or a prompt that's quietly too long.

Build a Handlebars-like template engine and a token-budgeted prompt builder in pure TypeScript. Write your code in `src/index.ts`.

```bash
npm test -- 021
npm run test:solution -- 021
```

`TemplateError` and `MissingVariableError` (with a `variable` property) are given in the starter. Use them for every error below, unless a `RangeError` is stated.

---

## L1 · `{{var}}` interpolation with missing-variable errors

```ts
render('Hello {{name}}, you are {{ age }}.', { name: 'Asha', age: 30 });   // 'Hello Asha, you are 30.'
render('{{user.name}}', { user: { name: 'Ravi' } });                        // 'Ravi'
render('Hi {{email}}', {});                                                 // throws MissingVariableError (variable: 'email')
```

- `render(template, vars, opts?)`. A tag is `{{ ... }}`; spaces inside the braces are ignored.
- A variable tag holds a path: identifiers (`[A-Za-z_]\w*`) joined by dots. Anything else (for example `{{ first name }}`) throws `TemplateError` with `"invalid tag"`. `{{}}` is also an error.
- Look the path up in `vars`, following **own** properties only (so `{{constructor}}` is missing, not a function).
- `undefined` or `null` → throw `MissingVariableError(path)`. Its message is `missing variable: <path>`.
- Strings, numbers and booleans render with `String(value)` (`false` → `'false'`, `0` → `'0'`, `''` → `''`). Objects and arrays throw `TemplateError` with `"cannot render"`.
- `{{` without a closing `}}` throws `TemplateError` with `"unclosed tag"`. A stray `}}` outside a tag is plain text.

## L2 · Conditionals, loops and escaping

- `{{#if path}} ... {{else}} ... {{/if}}` (`else` optional). Falsy: missing, `null`, `false`, `0`, `''` and empty arrays. A missing variable in a condition is **not** an error.
- `{{#each path}} ... {{/each}}` renders the body once per array item. Inside it:
  - `{{this}}` is the current item, `{{this.field}}` a field of it, `{{@index}}` the 0-based index (innermost loop wins);
  - other paths still resolve from the top-level `vars`.
  - A missing list throws `MissingVariableError`; a non-array throws `TemplateError` mentioning `each`.
  - `this` or `@index` outside a loop throws `TemplateError`.
- Blocks nest. Errors (all `TemplateError`): a block never closed (`"unclosed block"`), a close tag or `{{else}}` that doesn't match the open block (`"unexpected"`), any other `{{#...}}` (`"unknown block"`).
- **Escaping:**
  - `\{{` in the template renders a literal `{{` (the backslash is removed and the text after it is not a tag).
  - Variable values are inserted as data and **never parsed** as template syntax.
  - Option `escape: (value: string) => string` is applied to every interpolated value (for example to XML-escape documents placed inside tags), not to the template's own text.

## L3 · Partials and token-budgeted sections

- `{{> name}}` (or `{{>name}}`) renders `opts.partials[name]` in place, with the same variables and loop scope. An unknown partial throws `TemplateError` with `"unknown partial"`.
- Nesting partials deeper than `opts.maxDepth` (default `10`) throws `TemplateError` with `"depth"`. With `maxDepth: 1` a partial may render, but a partial inside it may not.
- `buildPrompt(sections, budget, countTokens, separator = '\n\n'): { text, included, dropped, tokens }`
  - `Section = { name, content, priority, required? }`. Sections whose content is empty after trimming are skipped (in neither list).
  - `text` joins the kept sections' content with `separator`, in their **original order**. `tokens = countTokens(text)`, so separators count.
  - While `tokens > budget`, drop the non-required section with the **lowest priority**. On a tie, drop the one that comes **later**. Recount after each drop. `dropped` lists names in the order they were dropped; `included` lists kept names in original order.
  - Required sections are never dropped. If they alone are over budget, throw `TemplateError` with `"budget"`.
  - `budget` must be a number ≥ 0, or throw a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
