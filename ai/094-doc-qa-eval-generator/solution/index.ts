export type Chunk = { id: string; docId: string; text: string };
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QAPair = { question: string; answer: string; chunkId: string; docId: string; difficulty: Difficulty };
export type Complete = (prompt: string) => Promise<string>;

export type RejectReason = 'not-a-question' | 'too-short' | 'empty-answer' | 'answer-in-question' | 'ungrounded' | 'duplicate';
export type Rejection = { pair: QAPair; reason: RejectReason };

export interface FilterOptions {
  minQuestionWords?: number; // default 4
  minGrounding?: number; // default 0.5
  dupThreshold?: number; // default 0.8
}

export type Stats = Record<string, Record<Difficulty, number>>;

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

// ---------- L1 ----------

export function buildPrompt(chunk: Chunk, n: number): string {
  return [
    `Write ${n} question-answer pairs that can be answered using only the passage below.`,
    'Reply with a JSON array of objects: {"question": string, "answer": string, "difficulty": "easy" | "medium" | "hard"}.',
    'Passage:',
    '"""',
    chunk.text,
    '"""',
  ].join('\n');
}

/** Models often wrap JSON in ```json fences; strip them before parsing. */
function stripFences(raw: string): string {
  const m = raw.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1]! : raw.trim();
}

export function parsePairs(raw: string, chunk: Chunk): QAPair[] | null {
  let data: unknown;
  try {
    data = JSON.parse(stripFences(raw));
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;
  const out: QAPair[] = [];
  for (const item of data) {
    if (typeof item !== 'object' || item === null) continue;
    const { question, answer, difficulty } = item as Record<string, unknown>;
    if (typeof question !== 'string' || typeof answer !== 'string') continue;
    if (!question.trim() || !answer.trim()) continue;
    const d = DIFFICULTIES.includes(difficulty as Difficulty) ? (difficulty as Difficulty) : 'medium';
    out.push({ question: question.trim(), answer: answer.trim(), chunkId: chunk.id, docId: chunk.docId, difficulty: d });
  }
  return out;
}

export async function generateQA(
  chunks: Chunk[],
  llm: Complete,
  opts: { perChunk: number },
): Promise<{ pairs: QAPair[]; failures: string[] }> {
  if (!Number.isInteger(opts.perChunk) || opts.perChunk < 1) throw new RangeError('perChunk must be a positive integer');
  const pairs: QAPair[] = [];
  const failures: string[] = [];
  for (const chunk of chunks) {
    let parsed: QAPair[] | null;
    try {
      parsed = parsePairs(await llm(buildPrompt(chunk, opts.perChunk)), chunk);
    } catch {
      parsed = null;
    }
    if (parsed === null) failures.push(chunk.id);
    else pairs.push(...parsed.slice(0, opts.perChunk));
  }
  return { pairs, failures };
}

// ---------- L2 ----------

export function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const wordsOf = (text: string) => normalizeQuestion(text).split(' ').filter(Boolean);

export function jaccard(a: string, b: string): number {
  const A = new Set(wordsOf(a));
  const B = new Set(wordsOf(b));
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export function filterPairs(pairs: QAPair[], chunks: Chunk[], opts: FilterOptions = {}): { kept: QAPair[]; rejected: Rejection[] } {
  const { minQuestionWords = 4, minGrounding = 0.5, dupThreshold = 0.8 } = opts;
  const chunkWords = new Map(chunks.map((c) => [c.id, new Set(wordsOf(c.text))]));
  const kept: QAPair[] = [];
  const rejected: Rejection[] = [];

  const reasonFor = (p: QAPair): RejectReason | null => {
    if (!p.question.trim().endsWith('?')) return 'not-a-question';
    if (wordsOf(p.question).length < minQuestionWords) return 'too-short';
    const answer = normalizeQuestion(p.answer);
    if (!answer) return 'empty-answer';
    // Word-boundary check so "art" doesn't match inside "start".
    if (` ${normalizeQuestion(p.question)} `.includes(` ${answer} `)) return 'answer-in-question';
    const source = chunkWords.get(p.chunkId);
    const aw = answer.split(' ');
    const grounded = source ? aw.filter((w) => source.has(w)).length / aw.length : 0;
    if (grounded < minGrounding) return 'ungrounded';
    if (kept.some((k) => jaccard(k.question, p.question) >= dupThreshold)) return 'duplicate';
    return null;
  };

  for (const p of pairs) {
    const reason = reasonFor(p);
    if (reason) rejected.push({ pair: p, reason });
    else kept.push(p);
  }
  return { kept, rejected };
}

// ---------- L3 ----------

export function stats(pairs: QAPair[]): Stats {
  const out: Stats = {};
  for (const p of pairs) {
    const row = (out[p.docId] ??= { easy: 0, medium: 0, hard: 0 });
    row[p.difficulty]++;
  }
  return out;
}

/** Up to perDoc pairs per document, taken round-robin easy → medium → hard so each doc gets a mix. */
export function balance(pairs: QAPair[], opts: { perDoc: number }): QAPair[] {
  if (!Number.isInteger(opts.perDoc) || opts.perDoc < 1) throw new RangeError('perDoc must be a positive integer');
  const byDoc = new Map<string, Record<Difficulty, QAPair[]>>();
  for (const p of pairs) {
    let buckets = byDoc.get(p.docId);
    if (!buckets) byDoc.set(p.docId, (buckets = { easy: [], medium: [], hard: [] }));
    buckets[p.difficulty].push(p);
  }
  const out: QAPair[] = [];
  for (const buckets of byDoc.values()) {
    let taken = 0;
    while (taken < opts.perDoc && DIFFICULTIES.some((d) => buckets[d].length > 0)) {
      for (const d of DIFFICULTIES) {
        if (taken >= opts.perDoc) break;
        const next = buckets[d].shift();
        if (next) {
          out.push(next);
          taken++;
        }
      }
    }
  }
  return out;
}

export async function buildEvalSet(
  chunks: Chunk[],
  llm: Complete,
  opts: { perChunk: number; perDoc: number } & FilterOptions,
): Promise<{ pairs: QAPair[]; rejected: Rejection[]; failures: string[]; stats: Stats }> {
  const { pairs: raw, failures } = await generateQA(chunks, llm, { perChunk: opts.perChunk });
  const { kept, rejected } = filterPairs(raw, chunks, opts);
  const pairs = balance(kept, { perDoc: opts.perDoc });
  return { pairs, rejected, failures, stats: stats(pairs) };
}
