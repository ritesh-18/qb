# 006 · Sentence Splitter

**Topic:** text processing for RAG and evaluation · **Why it matters:** sentence boundaries are used for chunking, citation checking, highlighting answers, text-to-speech and evaluation metrics. A splitter that breaks on "Dr." or "3.50" corrupts every step after it.

Build a rule-based sentence splitter that works for English, Hindi and Chinese, and returns offsets. Write your code in `src/index.ts`.

```bash
npm test -- 006
npm run test:solution -- 006
```

---

## L1 · Split on `.` `!` `?`

```ts
splitSentences('Hello world. How are you? I am fine!');
// ['Hello world.', 'How are you?', 'I am fine!']
```

- `new SentenceSplitter(opts?)` with `split(text): string[]`, and a helper `splitSentences(text)` that uses default options.
- The Latin terminators are `.` `!` `?` and `…`. A **run** of terminators stays together (`?!`, `...`).
- A sentence ends after a terminator run that is followed by whitespace or the end of the text.
- Each sentence is trimmed. Empty sentences are dropped. Text after the last terminator is the last sentence.
- Empty or whitespace-only input gives `[]`.

## L2 · Abbreviations, decimals and quotes

Refine the rule for Latin terminators. After a terminator run, first take any **closing characters** that follow it into the sentence: `"` `'` `”` `’` `)` `]` `»`. Then do **not** split if any of these is true:

1. The next character is not whitespace and not the end of the text (`3.50`, `example.com`, `e.g.,`).
2. The run is a single `.` and the word just before it (the non-space characters since the sentence started, without leading `(` `"` `'` `“` `‘` `[`), lowercased and with the `.` added, is in the abbreviation list. For example `Dr.` and `e.g.`.
3. The run is a single `.` and the word before it is a single uppercase letter (an initial: `J. K. Rowling`).
4. The next non-space character is a lowercase letter (`\p{Ll}`). Sentences don't start lowercase: `Wait... what?` is one sentence.

- `new SentenceSplitter({ abbreviations })` **replaces** the default list. Entries include the final `.` and match case-insensitively.
- `DEFAULT_ABBREVIATIONS` (exported): `mr. mrs. ms. dr. prof. sr. jr. st. vs. e.g. i.e. inc. ltd. co. fig.`

## L3 · Hindi, Chinese and offsets

- These terminators also end a sentence: Hindi danda `।` and double danda `॥`, and the CJK `。` `！` `？`. If a terminator run contains one of them, split **even if no space follows** and skip the L2 checks (Chinese doesn't use spaces, and the danda is often written directly against the next word).
- `splitWithOffsets(text): { text, start, end }[]`, where `start` and `end` are UTF-16 indexes into the original text and `text.slice(start, end) === sentence.text` (after trimming).

```ts
splitSentences('मैं घर जा रहा हूँ। तुम कहाँ हो?'); // ['मैं घर जा रहा हूँ।', 'तुम कहाँ हो?']
splitSentences('你好。今天天气很好！');          // ['你好。', '今天天气很好！']
```

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
