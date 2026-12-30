export type SentenceSpan = { text: string; start: number; end: number };

export const DEFAULT_ABBREVIATIONS = [
  'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'st.', 'vs.', 'e.g.', 'i.e.', 'inc.', 'ltd.', 'co.', 'fig.',
];

const LATIN_END = new Set(['.', '!', '?', '…']);
// These end a sentence even with no space after them (CJK has no spaces; danda is often glued).
const SPACELESS_END = new Set(['।', '॥', '。', '！', '？']);
const CLOSERS = new Set(['"', "'", '”', '’', ')', ']', '»']);

const isEnd = (ch: string | undefined) => ch !== undefined && (LATIN_END.has(ch) || SPACELESS_END.has(ch));
const isSpace = (ch: string | undefined) => ch !== undefined && /\s/.test(ch);

export class SentenceSplitter {
  private readonly abbreviations: Set<string>;

  constructor(opts: { abbreviations?: string[] } = {}) {
    this.abbreviations = new Set((opts.abbreviations ?? DEFAULT_ABBREVIATIONS).map((a) => a.toLowerCase()));
  }

  split(text: string): string[] {
    return this.splitWithOffsets(text).map((s) => s.text);
  }

  splitWithOffsets(text: string): SentenceSpan[] {
    const out: SentenceSpan[] = [];
    let start = 0;

    const emit = (from: number, to: number) => {
      // Trim, but keep offsets pointing into the original text.
      while (from < to && isSpace(text[from])) from++;
      while (to > from && isSpace(text[to - 1])) to--;
      if (to > from) out.push({ text: text.slice(from, to), start: from, end: to });
    };

    for (let i = 0; i < text.length; i++) {
      if (!isEnd(text[i])) continue;
      const runStart = i;
      let end = i + 1;
      while (isEnd(text[end])) end++; // "?!", "..."
      const run = text.slice(runStart, end);
      while (CLOSERS.has(text[end]!)) end++; // closing quotes belong to the sentence
      i = end - 1;

      const spaceless = [...run].some((c) => SPACELESS_END.has(c));
      if (!spaceless && !this.latinBoundary(text, start, runStart, run, end)) continue;
      emit(start, end);
      start = end;
    }
    emit(start, text.length);
    return out;
  }

  private latinBoundary(text: string, sentStart: number, runStart: number, run: string, end: number): boolean {
    // "3.14", "example.com", "e.g.," : the terminator must be followed by whitespace or the end.
    if (end < text.length && !isSpace(text[end])) return false;
    if (run === '.') {
      const word = /(\S+)$/.exec(text.slice(sentStart, runStart))?.[1]?.replace(/^[("'“‘[]+/, '') ?? '';
      if (this.abbreviations.has(`${word.toLowerCase()}.`)) return false;
      if (/^\p{Lu}$/u.test(word)) return false; // an initial, as in "J. K. Rowling"
    }
    // "Wait... what?" : a sentence doesn't start with a lowercase letter.
    let j = end;
    while (isSpace(text[j])) j++;
    if (j < text.length && /\p{Ll}/u.test(text[j]!)) return false;
    return true;
  }
}

export function splitSentences(text: string): string[] {
  return new SentenceSplitter().split(text);
}
