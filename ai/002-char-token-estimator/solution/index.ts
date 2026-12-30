export type EstimateMethod = 'chars' | 'words' | 'max';

export type ModelInfo = {
  contextWindow: number;
  maxOutputTokens?: number;
  inputPer1M: number; // USD per 1M input tokens
  outputPer1M: number; // USD per 1M output tokens
  cachedInputPer1M?: number; // USD per 1M cached input tokens
};

export type FitResult = {
  fits: boolean;
  reason: 'ok' | 'context' | 'output-limit';
  promptTokens: number;
  outputTokens: number;
  total: number;
  remaining: number;
};

export type Usage = { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
export type CostBreakdown = { input: number; cachedInput: number; output: number; total: number };

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/u;
const PICTO = /\p{Extended_Pictographic}/u;

/** Weight of one code point, in tokens. */
function weight(ch: string): number {
  if (ch.codePointAt(0)! <= 0x7f) return 0.25; // ASCII: ~4 chars per token
  if (CJK.test(ch) || PICTO.test(ch)) return 1; // one or more tokens each
  return 0.5; // other scripts (Devanagari, Cyrillic, accents...)
}

export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

export function estimateTokens(text: string, method: EstimateMethod = 'max'): number {
  let byChars = 0;
  for (const ch of text) byChars += weight(ch); // for..of walks code points, not UTF-16 units
  const chars = Math.ceil(byChars);
  const words = Math.ceil(countWords(text) * 1.3);
  if (method === 'chars') return chars;
  if (method === 'words') return words;
  return Math.max(chars, words);
}

export class TokenBudget {
  private readonly models: Record<string, ModelInfo>;
  private readonly estimate: (text: string) => number;
  private readonly margin: number;

  constructor(
    models: Record<string, ModelInfo>,
    opts: { estimate?: (text: string) => number; safetyMargin?: number } = {},
  ) {
    const margin = opts.safetyMargin ?? 0;
    if (!(margin >= 0 && margin < 1)) throw new RangeError('safetyMargin must be in [0, 1)');
    this.models = models;
    this.estimate = opts.estimate ?? ((t) => estimateTokens(t));
    this.margin = margin;
  }

  private model(name: string): ModelInfo {
    const m = this.models[name];
    if (!m) throw new Error(`unknown model: ${name}`);
    return m;
  }

  promptTokens(prompt: string): number {
    // 50 * 1.1 is 55.000000000000007 in floating point; the epsilon stops ceil turning it into 56.
    return Math.ceil(this.estimate(prompt) * (1 + this.margin) - 1e-9);
  }

  check(model: string, prompt: string, maxOutputTokens: number): FitResult {
    const m = this.model(model);
    if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 0) {
      throw new RangeError('maxOutputTokens must be a non-negative integer');
    }
    const promptTokens = this.promptTokens(prompt);
    const total = promptTokens + maxOutputTokens;
    const remaining = m.contextWindow - total;
    let reason: FitResult['reason'] = 'ok';
    if (m.maxOutputTokens !== undefined && maxOutputTokens > m.maxOutputTokens) reason = 'output-limit';
    else if (remaining < 0) reason = 'context';
    return { fits: reason === 'ok', reason, promptTokens, outputTokens: maxOutputTokens, total, remaining };
  }

  maxPromptTokens(model: string, maxOutputTokens: number): number {
    return Math.max(0, this.model(model).contextWindow - maxOutputTokens);
  }

  // L3
  cost(model: string, usage: Usage): CostBreakdown {
    const m = this.model(model);
    const cached = usage.cachedInputTokens ?? 0;
    if (usage.inputTokens < 0 || usage.outputTokens < 0 || cached < 0) throw new RangeError('token counts must be >= 0');
    if (cached > usage.inputTokens) throw new RangeError('cachedInputTokens cannot exceed inputTokens');
    // Cached tokens are a subset of input tokens, billed at the cheaper rate.
    const input = ((usage.inputTokens - cached) * m.inputPer1M) / 1e6;
    const cachedInput = (cached * (m.cachedInputPer1M ?? m.inputPer1M)) / 1e6;
    const output = (usage.outputTokens * m.outputPer1M) / 1e6;
    return { input, cachedInput, output, total: input + cachedInput + output };
  }

  worstCaseCost(model: string, prompt: string, maxOutputTokens: number): number {
    return this.cost(model, { inputTokens: this.promptTokens(prompt), outputTokens: maxOutputTokens }).total;
  }

  cheapestFitting(prompt: string, maxOutputTokens: number): string | null {
    let best: string | null = null;
    let bestCost = Infinity;
    for (const name of Object.keys(this.models)) {
      if (!this.check(name, prompt, maxOutputTokens).fits) continue;
      const c = this.worstCaseCost(name, prompt, maxOutputTokens);
      if (c < bestCost) { best = name; bestCost = c; } // strict < keeps the first on ties
    }
    return best;
  }
}
