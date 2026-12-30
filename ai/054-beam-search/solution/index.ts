/** Given the full sequence so far (prompt + generated), return a log-probability for every token id. */
export type NextTokenModel = (tokens: readonly number[]) => number[];

export interface GreedyOptions {
  maxTokens: number;
  eosId: number;
  /** L3: stop when the output ends with one of these; the stop sequence is removed from the output. */
  stopSequences?: number[][];
}

export interface BeamOptions extends GreedyOptions {
  beamWidth: number;
  /** alpha in score = logProb / length^alpha. Default 1. 0 disables normalisation. */
  lengthPenalty?: number;
  /** L3: how many hypotheses to return (<= beamWidth). Default beamWidth. */
  numReturn?: number;
  /** L3: penalty per earlier pick in the same step that chose the same token. Default 0. */
  diversityPenalty?: number;
}

export interface Hypothesis {
  /** Generated tokens, without the EOS token and without a matched stop sequence. */
  tokens: number[];
  /** Sum of log-probabilities of every generated token, including EOS / stop tokens. */
  logProb: number;
  /** Number of tokens the model generated for this hypothesis, including EOS / stop tokens. */
  length: number;
  score: number;
  /** true if it ended with EOS or a stop sequence, false if it ran out of maxTokens. */
  finished: boolean;
}

function validate(opts: GreedyOptions) {
  if (!Number.isInteger(opts.maxTokens) || opts.maxTokens < 0) throw new RangeError('maxTokens must be an integer >= 0');
}

/** Length of the stop sequence the tokens end with, or 0. */
function stopMatch(tokens: number[], stops: number[][] | undefined): number {
  for (const s of stops ?? []) {
    if (s.length === 0 || s.length > tokens.length) continue;
    const off = tokens.length - s.length;
    if (s.every((t, i) => tokens[off + i] === t)) return s.length;
  }
  return 0;
}

function argmax(xs: number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > xs[best]!) best = i;
  return best;
}

// ---------- L1 ----------

export function greedyDecode(model: NextTokenModel, prompt: number[], opts: GreedyOptions): number[] {
  validate(opts);
  const out: number[] = [];
  for (let step = 0; step < opts.maxTokens; step++) {
    const next = argmax(model([...prompt, ...out]));
    if (next === opts.eosId) break;
    out.push(next);
    const cut = stopMatch(out, opts.stopSequences);
    if (cut > 0) return out.slice(0, out.length - cut);
  }
  return out;
}

// ---------- L2 + L3 ----------

type Beam = { tokens: number[]; logProb: number };

const lexCompare = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
};

export function beamSearch(model: NextTokenModel, prompt: number[], opts: BeamOptions): Hypothesis[] {
  validate(opts);
  const { beamWidth, eosId, maxTokens, lengthPenalty = 1, diversityPenalty = 0 } = opts;
  const numReturn = opts.numReturn ?? beamWidth;
  if (!Number.isInteger(beamWidth) || beamWidth < 1) throw new RangeError('beamWidth must be an integer >= 1');
  if (!Number.isInteger(numReturn) || numReturn < 1 || numReturn > beamWidth) throw new RangeError('numReturn must be in [1, beamWidth]');

  const score = (logProb: number, length: number) => logProb / Math.pow(Math.max(1, length), lengthPenalty);
  const done: Hypothesis[] = [];
  let live: Beam[] = [{ tokens: [], logProb: 0 }];

  for (let step = 0; step < maxTokens && live.length > 0; step++) {
    const candidates: Beam[] = [];
    for (const beam of live) {
      const lp = model([...prompt, ...beam.tokens]);
      lp.forEach((l, t) => {
        if (l !== -Infinity) candidates.push({ tokens: [...beam.tokens, t], logProb: beam.logProb + l });
      });
    }
    candidates.sort((a, b) => b.logProb - a.logProb || lexCompare(a.tokens, b.tokens));

    // Pick beamWidth candidates. With a diversity penalty, each pick makes the same last token less attractive.
    const picked: Beam[] = [];
    const usedLast = new Map<number, number>();
    const pool = [...candidates];
    while (picked.length < beamWidth && pool.length > 0) {
      let bestIdx = 0, bestAdj = -Infinity;
      pool.forEach((c, i) => {
        const adj = c.logProb - diversityPenalty * (usedLast.get(c.tokens.at(-1)!) ?? 0);
        if (adj > bestAdj) { bestAdj = adj; bestIdx = i; } // strict >, so earlier (better-ranked) wins ties
      });
      const [c] = pool.splice(bestIdx, 1);
      picked.push(c!);
      const last = c!.tokens.at(-1)!;
      usedLast.set(last, (usedLast.get(last) ?? 0) + 1);
    }

    live = [];
    for (const c of picked) {
      const length = c.tokens.length;
      if (c.tokens.at(-1) === eosId) {
        done.push({ tokens: c.tokens.slice(0, -1), logProb: c.logProb, length, score: score(c.logProb, length), finished: true });
        continue;
      }
      const cut = stopMatch(c.tokens, opts.stopSequences);
      if (cut > 0) {
        done.push({ tokens: c.tokens.slice(0, -cut), logProb: c.logProb, length, score: score(c.logProb, length), finished: true });
        continue;
      }
      live.push(c);
    }
  }

  for (const b of live) {
    done.push({ tokens: b.tokens, logProb: b.logProb, length: b.tokens.length, score: score(b.logProb, b.tokens.length), finished: false });
  }

  done.sort((a, b) => b.score - a.score || b.logProb - a.logProb || lexCompare(a.tokens, b.tokens));
  // Different paths can produce the same visible text (e.g. EOS vs a stop sequence). Keep the best one.
  const seen = new Set<string>();
  const unique = done.filter((h) => {
    const key = h.tokens.join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.slice(0, numReturn);
}
