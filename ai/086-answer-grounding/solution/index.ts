export const STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'is', 'are',
  'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'as', 'i', 'you', 'we', 'they',
  'he', 'she', 'our', 'your', 'their', 'not', 'no', 'do', 'does', 'did', 'has', 'have', 'had', 'will', 'can',
  'may', 'if', 'then', 'so', 'than', 'also',
]);

export type SentenceReport = {
  text: string;
  score: number;
  supported: boolean;
  unsupportedNumbers: string[];
  unsupportedEntities: string[];
};

export type GroundingReport = {
  sentences: SentenceReport[];
  score: number;
  grounded: boolean;
  unsupportedNumbers: string[];
  unsupportedEntities: string[];
};

export function splitSentences(text: string): string[] {
  // Split only where . ! ? is followed by whitespace, so "3.5" stays whole.
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
}

export function contentWords(text: string): string[] {
  // Numbers stay whole and lose their thousands separators: "1,200" -> "1200", "3.5" -> "3.5".
  const words = (text.toLowerCase().match(/[a-z]+|\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map((w) => w.replace(/,/g, ''));
  return [...new Set(words.filter((w) => !STOPWORDS.has(w)))];
}

export function sentenceSupport(sentence: string, sources: string[]): number {
  const words = contentWords(sentence);
  if (words.length === 0) return 1; // nothing to check
  let best = 0;
  // Compare with each source *sentence*: words scattered across a whole document prove nothing.
  for (const src of sources) {
    for (const chunk of splitSentences(src)) {
      const have = new Set(contentWords(chunk));
      const hit = words.filter((w) => have.has(w)).length;
      best = Math.max(best, hit / words.length);
    }
  }
  return best;
}

export function extractNumbers(text: string): Array<{ raw: string; value: number }> {
  const re = /(?<![A-Za-z0-9.])\d+(?:,\d{3})*(?:\.\d+)?%?(?![A-Za-z0-9])/g;
  return [...text.matchAll(re)].map((m) => ({ raw: m[0], value: Number(m[0].replace(/[,%]/g, '')) }));
}

const strip = (w: string) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
const isCap = (w: string) => /^[A-Z][A-Za-z0-9&'-]*$/.test(w);

function entitiesOfSentence(sentence: string): string[] {
  const out: string[] = [];
  const tokens = sentence.split(/\s+/).filter(Boolean);
  let run: string[] = [];
  let runStart = -1;
  const flush = () => {
    let words = run;
    if (runStart === 0 && words.length && STOPWORDS.has(words[0]!.toLowerCase())) words = words.slice(1);
    const allStop = words.every((w) => STOPWORDS.has(w.toLowerCase()));
    // A single capitalised word at the start of a sentence is usually just a capitalised word.
    const ambiguous = runStart === 0 && run.length === 1;
    if (words.length && !allStop && !ambiguous) out.push(words.join(' '));
    run = [];
    runStart = -1;
  };
  tokens.forEach((tok, i) => {
    const w = strip(tok);
    if (w && isCap(w)) {
      if (run.length === 0) runStart = i;
      run.push(w);
      if (/[,.;:!?)"]$/.test(tok)) flush(); // punctuation ends a name
    } else if (run.length) {
      flush();
    }
  });
  if (run.length) flush();
  return out;
}

export function extractEntities(text: string): string[] {
  return [...new Set(splitSentences(text).flatMap(entitiesOfSentence))];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function mentions(sources: string[], phrase: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${escapeRe(phrase.toLowerCase())}($|[^a-z0-9])`);
  return sources.some((s) => re.test(s.toLowerCase()));
}

export function checkGrounding(answer: string, sources: string[], opts: { threshold?: number } = {}): GroundingReport {
  const threshold = opts.threshold ?? 0.5;
  const sourceValues = new Set(sources.flatMap((s) => extractNumbers(s).map((n) => n.value)));
  const sentences = splitSentences(answer).map((text): SentenceReport => {
    const score = sentenceSupport(text, sources);
    const unsupportedNumbers = [...new Set(extractNumbers(text).filter((n) => !sourceValues.has(n.value)).map((n) => n.raw))];
    const unsupportedEntities = entitiesOfSentence(text).filter((e) => !mentions(sources, e));
    const supported = score >= threshold && unsupportedNumbers.length === 0 && unsupportedEntities.length === 0;
    return { text, score, supported, unsupportedNumbers, unsupportedEntities: [...new Set(unsupportedEntities)] };
  });
  const score = sentences.length ? sentences.reduce((s, r) => s + r.score, 0) / sentences.length : 1;
  return {
    sentences,
    score,
    grounded: sentences.every((s) => s.supported),
    unsupportedNumbers: [...new Set(sentences.flatMap((s) => s.unsupportedNumbers))],
    unsupportedEntities: [...new Set(sentences.flatMap((s) => s.unsupportedEntities))],
  };
}
