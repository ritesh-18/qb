# 005 · Markdown-Aware Chunker: Solution and analysis

## Why interviewers ask this

- **Most internal knowledge is Markdown**, or HTML that converts to it: Confluence and Notion exports, GitHub READMEs, product docs. A chatbot over company docs lives or dies by how these are chunked.
- **A chunk without context is ambiguous.** A chunk that says "Run `npm install` and restart" could belong to any product. If you prepend "Payments SDK > Install > On Windows", both the embedding and the model know what it's about. This is often called contextual chunk headers, and it's one of the cheapest retrieval improvements there is.
- **It tests parsing discipline:** a small state machine (inside a code fence or not), a stack for the heading path, and careful edge cases like `C#` and `#hashtag`.

**What they expect from a 2-year AI engineer:** split on headings correctly (including code fences), keep chunks inside one section, and explain why breadcrumbs and anchors improve retrieval and citations. Bonus: knowing that a real project would use a Markdown parser such as `remark` or `markdown-it` rather than regular expressions, and why this exercise doesn't.

## The key idea

Headings form a tree. Walk the lines once and keep a **stack** of open headings:

```
# Guide            stack: [Guide]
## Install         stack: [Guide, Install]
### On Windows     stack: [Guide, Install, On Windows]
## Usage           pop until top level < 2 → [Guide], push → [Guide, Usage]
```

The stack at any moment is the section's `path`. Then three rules:

1. **Sections are hard boundaries.** Never put the end of "Install" and the start of "Usage" in one chunk.
2. **Inside a section, split by size** (paragraphs first, then words).
3. **Give every chunk its context** (breadcrumb) and **its address** (anchor), so it can be found and cited.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | sections + paths | One pass, a heading stack, and a fence flag so `# comment` in a bash block isn't a heading. |
| L2 | size limit | Split inside sections only; paragraphs first; `part`/`totalParts` so the caller can stitch parts back together. |
| L3 | breadcrumb, TOC, anchors | Breadcrumb in the embedded text; GitHub-compatible slugs with de-duplication; links for citations. |

**Why embed the breadcrumb but also keep `text` separately?** `embedText` goes to the embedding model, so the vector captures the topic. When you show a citation or put the chunk in the prompt, you may want the plain `text` plus a nicely formatted source line instead. Keep both.

**Why GitHub-style slugs?** So the link actually opens the right section in the rendered docs. If your docs site uses a different slug rule, match that. A link that lands on the wrong heading is worse than no link.

**Why keep empty headings in the TOC but not as chunks?** A heading like `# Appendix` with nothing under it has no content worth retrieving, but it's still part of the document's structure.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core of L1:

```ts
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

for (const line of md.split(/\r?\n/)) {
  if (FENCE.test(line)) inFence = !inFence;
  const m = inFence ? null : HEADING.exec(line);
  if (!m) { lines.push(line); continue; }
  flush(); // close the previous section
  const level = m[1]!.length;
  while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
  stack.push({ level, text: m[2]!.trim() });
  current = { heading: m[2]!.trim(), level, path: stack.map((s) => s.text) };
}
flush();
```

The breadcrumb in L3:

```ts
const crumbs = s.path[0] === title ? s.path : [title, ...s.path];
const breadcrumb = crumbs.join(' > ');
const embedText = `${breadcrumb}\n\n${text}`;
```

## Complexity

- **splitByHeadings:** O(n) over the characters. The stack is at most 6 deep.
- **splitContent:** O(n) per section. `splitLong` uses `lastIndexOf` per cut, also linear overall.
- **buildIndex:** O(n) plus O(headings) for the slug map. Space O(n) for the output.

## Common mistakes

1. Treating `# comment` inside a code block as a heading. This is the most common bug, and it creates fake sections in every shell tutorial.
2. Not popping the stack correctly, so `## Usage` ends up under `### On Windows`. You must pop everything at the **same or deeper** level.
3. A heading regex that eats the `#` in `C#` or `F#`, or accepts `#hashtag` as a heading.
4. Packing chunks across section boundaries, so one chunk talks about two unrelated topics.
5. Duplicate anchors (`faq` twice) that link to the wrong section.
6. Putting only the heading, not the full path, in the breadcrumb. "Install" alone is ambiguous when every product has an Install section.
7. Dropping the preamble. Many READMEs put the most important summary before the first heading.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| one section per heading | Basic split and content trimming. |
| heading path | The stack pops correctly when going back up a level. |
| preamble and empty headings | Preamble only when non-empty; headings always kept; empty input. |
| fences, `#hashtag`, `C#` | The parsing edge cases. |
| packs paragraphs / splits at spaces | The L2 packing rules. |
| hard cut | A word longer than the limit. |
| never crosses sections + part numbers | Sections are hard boundaries. |
| empty sections produce no chunks | No empty chunks are embedded. |
| slugify | GitHub rules, including non-Latin text. |
| TOC with unique anchors | De-duplication of repeated headings. |
| title fallback | Option → first h1 → `Untitled`. |
| breadcrumb, embedText, link | The enrichment, including the preamble case. |
| title prefix | The breadcrumb when the title isn't the top heading. |

## How to test

```bash
cd practice/ai
npm test -- 005
npx vitest 005                  # watch mode
npx vitest run 005 -t "L2"      # one level
npm run test:solution -- 005
```

## Follow-up questions to expect

- **"Would you use regular expressions in production?"** No. A Markdown parser (`remark`, `markdown-it`) gives an AST with headings, code, tables and lists, and handles setext headings (underlined with `===`), HTML blocks and nested lists. The splitting logic stays the same; only the parsing changes.
- **"What about HTML and PDF?"** Convert HTML to Markdown, or use `h1`–`h6` tags directly. PDFs have no reliable headings, so you infer them from font size and layout, or use a layout-aware parser, and you lose some quality. That's why many teams prefer to ingest the original source of the docs.
- **"A section is huge. How do you keep context in later parts?"** The breadcrumb is in every part. You can also add a short summary of the section to each part, or retrieve a small part and then expand to the whole section at answer time.
- **"How do you use the table of contents?"** Show it to the model for navigation-style questions ("what does this guide cover?"), use it to route a question to a section before searching inside it, or let an agent browse the document as a tree.
- **"Docs get updated every day. What do you re-index?"** Hash each section, re-chunk and re-embed only the sections whose hash changed, and delete chunks for removed sections. Sections are a natural unit for incremental updates (see question 020).
