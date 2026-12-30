# 006 · Sentence Splitter: Solution and analysis

## Why interviewers ask this

- **Sentences are a unit in many AI pipelines.** Sentence-window retrieval, semantic chunking, checking that each sentence of an answer is supported by a source (question 017), highlighting citations, and streaming text-to-speech one sentence at a time all need good boundaries.
- **"Split on the period" is a classic trap.** It looks like a one-liner, but `Dr.`, `3.50`, `example.com`, quotes and ellipses break it. The interviewer wants to see you list the cases before coding, and make rules you can test.
- **Indian products deal with Indian languages.** Hindi uses the danda `।`, and a splitter that only knows `.` treats an entire Hindi paragraph as one sentence. Supporting it shows you think beyond English.

**What they expect from a 2-year AI engineer:** a clear, rule-based splitter with tests for each rule, honest about its limits, plus knowing when to use a library instead (`Intl.Segmenter` with `granularity: 'sentence'` in modern JavaScript, or spaCy, NLTK Punkt and similar tools in Python).

## The key idea

Find **candidate** boundaries (terminator runs), then run each one through a short list of **vetoes**:

```
"Dr. Smith paid 3.50 for it. He left."
   ^              ^         ^       ^
   │              │         │       └ end of text → split
   │              │         └ ". H": space, uppercase, "it" not an abbreviation → split
   │              └ ".5": no space after → veto (decimal)
   └ "Dr" + "." is an abbreviation → veto
```

Scripts like Hindi and Chinese are simpler. Their terminators (`।`, `。`) are not used for abbreviations or decimals, so they always split, even with no space after them.

Offsets come for free if you never build new strings while scanning: keep `start`, find `end`, trim by moving the indexes, and slice once.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | terminators + trimming | Scan once; group terminator runs; trim by index. |
| L2 | vetoes | Closers join the sentence; veto on no-space, abbreviation, initial, lowercase next word. Configurable list. |
| L3 | multilingual + offsets | Spaceless terminators skip the vetoes; offsets are UTF-16 indexes for `slice`. |

**The lowercase rule is a heuristic, not the truth.** It fixes `Wait... what?` and `e.g. hammers`, but it is wrong for a sentence that really does start lowercase (a username, `iPhone`). Every rule-based splitter makes trade-offs like this. The important thing is that each rule has a test, so you can change one without breaking the others.

**Why isn't `etc.` in the default list?** Because it often ends a sentence ("apples, pears, etc. Then we left."). Putting it in the list would join two sentences. Leaving it out sometimes splits a sentence in two. That choice depends on your data, which is why the list is configurable.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The scan:

```ts
for (let i = 0; i < text.length; i++) {
  if (!isEnd(text[i])) continue;
  const runStart = i;
  let end = i + 1;
  while (isEnd(text[end])) end++;               // "?!", "..."
  const run = text.slice(runStart, end);
  while (CLOSERS.has(text[end]!)) end++;         // 'He said "Stop."'
  i = end - 1;
  const spaceless = [...run].some((c) => SPACELESS_END.has(c));
  if (!spaceless && !this.latinBoundary(text, start, runStart, run, end)) continue;
  emit(start, end);
  start = end;
}
emit(start, text.length);
```

The vetoes:

```ts
if (end < text.length && !isSpace(text[end])) return false;          // 3.50, example.com
if (run === '.') {
  const word = /(\S+)$/.exec(text.slice(sentStart, runStart))?.[1]?.replace(/^[("'“‘[]+/, '') ?? '';
  if (this.abbreviations.has(`${word.toLowerCase()}.`)) return false; // Dr.
  if (/^\p{Lu}$/u.test(word)) return false;                           // J. K.
}
// next non-space char is lowercase → not a new sentence
```

## Complexity

- One pass over the text: O(n) for the scan. Finding the word before a period slices back to the sentence start, which is O(sentence length) per period. That's fine for normal text, but a very long text with many vetoed periods can make it closer to O(n²). Scanning backwards from the period to the previous space fixes that.
- Space: O(n) for the output.

## Common mistakes

1. `text.split(/[.!?]/)`, which loses the punctuation, breaks decimals and abbreviations, and makes offsets impossible.
2. Splitting before closing quotes, which gives `He said "Stop.` and a sentence that starts with `"`.
3. Treating each `.` in `...` as its own sentence end and producing empty sentences.
4. Only handling English, so a Hindi paragraph becomes one "sentence" and breaks sentence-level citations for Indian-language content.
5. Trimming strings and then searching for them with `indexOf` to get offsets. That returns the wrong position when the same sentence appears twice.
6. Computing offsets on code points while `slice` uses UTF-16 indexes, which puts every offset after an emoji off by one.
7. Hard-coding the abbreviation list with no way to change it, when legal, medical and scientific text each have their own abbreviations.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| simple sentences | Basic split and trim. |
| runs of terminators | `?!` and `...` stay together. |
| no final terminator | The tail isn't lost. |
| newlines, extra spaces, empty | Trimming and the empty cases. |
| abbreviations | `Dr.`, `Mr.`, `e.g.` don't split. |
| numbers, URLs, initials | The "no space after" and initial vetoes. |
| closing quotes and brackets | Closers stay with their sentence. |
| lowercase next word | The ellipsis case. |
| custom abbreviation list | It replaces the default and is case-insensitive. |
| Hindi danda | `।` and `॥` end sentences. |
| no space after danda / CJK | Spaceless terminators split anyway. |
| mixed scripts | All the rules together. |
| offsets | `slice(start, end)` gives back each sentence, including after emoji. |

## How to test

```bash
cd practice/ai
npm test -- 006
npx vitest 006                  # watch mode
npx vitest run 006 -t "L2"      # one level
npm run test:solution -- 006
```

## Follow-up questions to expect

- **"Would you write this in production?"** Usually not. Try `Intl.Segmenter(locale, { granularity: 'sentence' })` first (built into modern browsers and Node), or a trained model such as Punkt or spaCy. Writing it yourself shows you understand the failure cases, so you can test whatever library you pick.
- **"How do you know it works on your data?"** Take a few hundred real paragraphs, label the boundaries by hand, and measure precision and recall of the boundaries. Look at the errors, then add rules or abbreviations.
- **"What about text with no punctuation, like chat messages or speech transcripts?"** Rules don't help there. Use newlines and pauses, a model that adds punctuation, or chunk by tokens instead of sentences.
- **"How do you use sentences in RAG?"** Sentence-window retrieval: embed single sentences for precise matching, then give the model the matched sentence plus a few sentences around it. Or use sentence boundaries as the places where a chunker is allowed to cut.
- **"What about Urdu, Tamil or Bengali?"** Bengali also uses the danda. Urdu uses `۔` (Arabic full stop) and `؟`. Tamil and many other Indian languages mostly use `.`. Add the terminators per script and test each language with native-speaker examples.
