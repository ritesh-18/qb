export interface SamplingOptions {
  /** 0 means greedy (argmax). Default 1. */
  temperature?: number;
  /** Keep only the k highest logits. */
  topK?: number;
  /** Keep the smallest set of top tokens whose probability adds up to at least topP. */
  topP?: number;
}

export interface PenaltyOptions {
  /** Token ids generated so far (prompt tokens too, if you want them penalised). */
  generated: number[];
  /** CTRL-style: positive logits are divided by it, negative logits multiplied. Default 1 (off). */
  repetitionPenalty?: number;
  /** Subtracted once from every token that appeared at least once. Default 0. */
  presencePenalty?: number;
  /** Subtracted once per occurrence. Default 0. */
  frequencyPenalty?: number;
  /** Added to the logit of the given token id. A bias of -100 or less bans the token. */
  logitBias?: Record<number, number>;
}

const EPS = 1e-9;

// ---------- L1 ----------

export function softmax(logits: number[]): number[] {
  if (logits.length === 0) throw new RangeError('softmax of an empty array');
  const max = Math.max(...logits);
  if (max === -Infinity) throw new RangeError('every logit is -Infinity');
  // Subtracting the max keeps exp() from overflowing; it doesn't change the result.
  const exps = logits.map((x) => Math.exp(x - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export function argmax(xs: number[]): number {
  if (xs.length === 0) throw new RangeError('argmax of an empty array');
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > xs[best]!) best = i;
  return best;
}

// ---------- L2 ----------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Indices sorted by value descending; ties keep the lower index first. */
function rank(xs: number[]): number[] {
  return xs.map((_, i) => i).sort((a, b) => xs[b]! - xs[a]! || a - b);
}

function validate(opts: SamplingOptions, vocab: number) {
  const { temperature = 1, topK, topP } = opts;
  if (!(temperature >= 0) || !Number.isFinite(temperature)) throw new RangeError('temperature must be >= 0');
  if (topK !== undefined && (!Number.isInteger(topK) || topK < 1)) throw new RangeError('topK must be an integer >= 1');
  if (topP !== undefined && !(topP > 0 && topP <= 1)) throw new RangeError('topP must be in (0, 1]');
  if (vocab === 0) throw new RangeError('no logits');
}

export function filterLogits(logits: number[], opts: SamplingOptions = {}): number[] {
  validate(opts, logits.length);
  const { temperature = 1, topK, topP } = opts;
  if (temperature === 0) {
    const best = argmax(logits);
    return logits.map((x, i) => (i === best ? x : -Infinity));
  }
  let out = logits.map((x) => x / temperature);

  if (topK !== undefined && topK < out.length) {
    const keep = new Set(rank(out).slice(0, topK));
    out = out.map((x, i) => (keep.has(i) ? x : -Infinity));
  }

  if (topP !== undefined && topP < 1) {
    const probs = softmax(out);
    const keep = new Set<number>();
    let cum = 0;
    for (const i of rank(probs)) {
      keep.add(i);
      cum += probs[i]!;
      if (cum >= topP - EPS) break; // include the token that crosses the line
    }
    out = out.map((x, i) => (keep.has(i) ? x : -Infinity));
  }
  return out;
}

export function sample(logits: number[], opts: SamplingOptions, rng: () => number): number {
  const filtered = filterLogits(logits, opts);
  if ((opts.temperature ?? 1) === 0) return argmax(filtered);
  const probs = softmax(filtered);
  const r = rng();
  let cum = 0;
  let last = -1;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] === 0) continue;
    last = i;
    cum += probs[i]!;
    if (r < cum) return i;
  }
  return last; // r was just below 1 and rounding left cum slightly short
}

// ---------- L3 ----------

export function applyPenalties(logits: number[], opts: PenaltyOptions): number[] {
  const { generated, repetitionPenalty = 1, presencePenalty = 0, frequencyPenalty = 0, logitBias = {} } = opts;
  if (!(repetitionPenalty > 0)) throw new RangeError('repetitionPenalty must be > 0');
  const out = [...logits];

  const counts = new Map<number, number>();
  for (const id of generated) {
    if (!Number.isInteger(id) || id < 0 || id >= out.length) throw new RangeError(`token id ${id} out of range`);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const [id, n] of counts) {
    let x = out[id]!;
    // Dividing a negative logit would RAISE it, so negative logits are multiplied instead.
    x = x > 0 ? x / repetitionPenalty : x * repetitionPenalty;
    x -= presencePenalty + frequencyPenalty * n;
    out[id] = x;
  }

  for (const [key, bias] of Object.entries(logitBias)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 0 || id >= out.length) throw new RangeError(`logitBias token ${key} out of range`);
    out[id] = bias <= -100 ? -Infinity : out[id]! + bias;
  }
  return out;
}
