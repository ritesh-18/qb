export type CitedSentence = { index: number; text: string; citations: number[] };
export type Source = { id: number; text: string };
export type SentenceCheck = CitedSentence & {
  missingIds: number[];
  bestScore: number;
  bestSourceId: number | null;
  supported: boolean;
};
export type UnsupportedReason = 'no-citation' | 'missing-source' | 'low-overlap';
export type Unsupported = { index: number; text: string; bestScore: number; reason: UnsupportedReason };
export type Report = { sentences: SentenceCheck[]; unsupported: Unsupported[]; supportRate: number };

export type VerifyOptions = { threshold?: number };
export type ReportOptions = VerifyOptions & { requireCitation?: boolean };

export const STOPWORDS: ReadonlySet<string> = new Set(
  ('a an the is are was were be been being it its of in on at to for and or but with as by this that these ' +
    'those from has have had do does did not no so than then there their they he she we you i').split(' '),
);

const MARKER = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

// ---------- L1 ----------

/**
 * Split after . ! or ? (plus any citation markers that follow it) when whitespace comes next,
 * unless the next thing is another citation marker. So both "France [1]. It" and "France. [1] It" split
 * into the right two sentences.
 */
export function splitSentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?](?:\s*\[\d+(?:\s*,\s*\d+)*\])*)\s+(?!\[)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseCitations(answer: string): CitedSentence[] {
  return splitSentences(answer).map((sentence, index) => {
    const citations: number[] = [];
    for (const m of sentence.matchAll(MARKER)) {
      for (const part of m[1]!.split(',')) {
        const n = Number(part.trim());
        if (!citations.includes(n)) citations.push(n);
      }
    }
    const text = sentence
      .replace(MARKER, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.!?,;:])/g, '$1')
      .trim();
    return { index, text, citations };
  });
}

// ---------- L2 ----------

export function contentWords(text: string): string[] {
  const words = text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w && !STOPWORDS.has(w));
  return [...new Set(words)];
}

/** Fraction of the sentence's content words that also appear in the source. */
export function overlapScore(sentence: string, source: string): number {
  const s = contentWords(sentence);
  if (s.length === 0) return 0;
  const src = new Set(contentWords(source));
  return s.filter((w) => src.has(w)).length / s.length;
}

function checkThreshold(t: number) {
  if (!(t >= 0 && t <= 1)) throw new RangeError('threshold must be in [0, 1]');
}

export function verifyCitations(answer: string, sources: Source[], opts: VerifyOptions = {}): SentenceCheck[] {
  const threshold = opts.threshold ?? 0.5;
  checkThreshold(threshold);
  const byId = new Map(sources.map((s) => [s.id, s.text]));
  return parseCitations(answer).map((s) => {
    const missingIds = s.citations.filter((id) => !byId.has(id));
    let bestScore = 0;
    let bestSourceId: number | null = null;
    for (const id of s.citations) {
      const src = byId.get(id);
      if (src === undefined) continue;
      const score = overlapScore(s.text, src);
      if (bestSourceId === null || score > bestScore) {
        bestScore = score;
        bestSourceId = id;
      }
    }
    return { ...s, missingIds, bestScore, bestSourceId, supported: bestSourceId !== null && bestScore >= threshold };
  });
}

// ---------- L3 ----------

export function report(answer: string, sources: Source[], opts: ReportOptions = {}): Report {
  const requireCitation = opts.requireCitation ?? true;
  const sentences = verifyCitations(answer, sources, opts);
  const unsupported: Unsupported[] = [];
  let counted = 0;
  let supported = 0;
  for (const s of sentences) {
    if (s.citations.length === 0 && !requireCitation) continue; // uncited sentences are out of scope
    counted++;
    if (s.supported) {
      supported++;
      continue;
    }
    const reason: UnsupportedReason =
      s.citations.length === 0 ? 'no-citation' : s.bestSourceId === null ? 'missing-source' : 'low-overlap';
    unsupported.push({ index: s.index, text: s.text, bestScore: s.bestScore, reason });
  }
  return { sentences, unsupported, supportRate: counted === 0 ? 1 : supported / counted };
}
